import asyncio
import time

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.api.v1.endpoints.admin import router as admin_router
from backend.app.api.v1.endpoints.admin_domains import router as admin_domains_router
from backend.app.api.v1.endpoints.admin_review import router as admin_review_router
from backend.app.api.v1.endpoints.auth import router as auth_router
from backend.app.api.v1.endpoints.disputes import router as disputes_router
from backend.app.api.v1.endpoints.family import router as family_router
from backend.app.api.v1.endpoints.graph import router as graph_router
from backend.app.api.v1.endpoints.offline_list import router as offline_list_router
from backend.app.api.v1.endpoints.reports import router as reports_router
from backend.app.api.v1.endpoints.sos import router as sos_router
from backend.app.api.v1.endpoints.scoring import router as scoring_router
from backend.app.api.v1.endpoints.verification import router as verification_router
from backend.app.core.config import settings
from backend.app.core.database import get_neo4j_driver
from backend.app.core.domain_store import DatabaseNeedsUpdate
from backend.app.core.pg_store import InvalidRecord, StoreUnavailable, SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool, RateLimitGuard

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
)


@app.middleware("http")
async def security_and_telemetry_middleware(request: Request, call_next):
    started_at = time.perf_counter()
    forwarded = request.headers.get("x-forwarded-for", "")
    client_ip = (
        forwarded.split(",")[0].strip()
        if forwarded
        else (request.client.host if request.client else "unknown")
    )
    allowed, rate_limit, retry_after = RateLimitGuard.check_request(
        client_ip=client_ip,
        method=request.method,
        path=request.url.path,
    )
    if not allowed:
        response = JSONResponse(
            status_code=429,
            content={
                "detail": {
                    "code": "RATE_LIMIT_EXCEEDED",
                    "message": "Tần suất gửi yêu cầu vượt ngưỡng an toàn, vui lòng thử lại sau ít giây",
                }
            },
        )
        response.headers["Retry-After"] = str(retry_after)
    else:
        response = await call_next(request)

    elapsed_ms = (time.perf_counter() - started_at) * 1000.0
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"
    response.headers["X-RateLimit-Limit"] = str(rate_limit)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=(self)"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    if settings.APP_ENV.lower() == "production" or request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if request.url.path.startswith(("/api/v1/auth", "/api/v1/admin", "/api/v1/disputes")):
        response.headers["Cache-Control"] = "no-store"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.EFFECTIVE_CORS_ORIGINS,
    allow_credentials=settings.EFFECTIVE_CORS_ORIGINS != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StoreUnavailable)
async def store_unavailable(request: Request, exc: StoreUnavailable):
    return JSONResponse(
        status_code=503,
        content={
            "detail": {
                "code": "DATABASE_UNAVAILABLE",
                "message": "Hệ thống dữ liệu đang tạm bận. Thử lại sau ít phút.",
            }
        },
    )


@app.exception_handler(DatabaseNeedsUpdate)
async def database_needs_update(request: Request, exc: DatabaseNeedsUpdate):
    return JSONResponse(
        status_code=503,
        content={
            "detail": {
                "code": "DATABASE_NEEDS_UPDATE",
                "message": "Chức năng này chưa dùng được vì cơ sở dữ liệu chưa được cập nhật. Cần chạy tệp 07-domains.sql.",
            }
        },
    )


@app.exception_handler(InvalidRecord)
async def invalid_record(request: Request, exc: InvalidRecord):
    return JSONResponse(status_code=400, content={"detail": {"code": "INVALID_DATA", "message": f"{exc}."}})


app.include_router(verification_router, prefix=settings.API_V1_STR)
app.include_router(offline_list_router, prefix=settings.API_V1_STR)
app.include_router(auth_router, prefix=f"{settings.API_V1_STR}/auth", tags=["Authentication"])
app.include_router(graph_router, prefix=settings.API_V1_STR)
app.include_router(scoring_router, prefix=settings.API_V1_STR)
app.include_router(reports_router, prefix=settings.API_V1_STR)
app.include_router(sos_router, prefix=settings.API_V1_STR)
app.include_router(family_router, prefix=settings.API_V1_STR)
app.include_router(disputes_router, prefix=settings.API_V1_STR)
app.include_router(admin_router, prefix=settings.API_V1_STR)
app.include_router(admin_domains_router, prefix=settings.API_V1_STR)
app.include_router(admin_review_router, prefix=settings.API_V1_STR)


@app.get("/", tags=["Health"])
async def root_info():
    return {
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "docs": "/docs",
        "health": "/health",
        "keepalive": "/keepalive",
    }


@app.get(settings.API_V1_STR, tags=["Health"])
async def api_v1_info():
    return {
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "docs": "/docs",
        "groups": ["auth", "verify", "graph", "reports", "disputes", "sos", "alerts", "admin"],
    }


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "healthy", "service": settings.PROJECT_NAME, "version": settings.VERSION}


def _ping_postgres() -> str:
    dsn = SupabasePgStore.dsn()
    if not dsn:
        return "skipped"
    try:
        with PgConnectionPool.connect(dsn) as connection:
            connection.execute("SELECT 1")
        return "awake"
    except Exception:
        return "error"


def _ping_neo4j() -> str:
    driver = get_neo4j_driver()
    if driver is None:
        return "skipped"
    try:
        database = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
        with driver.session(**database) as session:
            session.run("RETURN 1").consume()
        return "awake"
    except Exception:
        return "error"


@app.api_route("/keepalive", methods=["GET", "HEAD"], tags=["Health"])
async def keepalive(db: bool = False):
    payload = {"status": "awake", "service": settings.PROJECT_NAME}
    if db:
        payload["postgres"], payload["neo4j"] = await asyncio.gather(
            run_in_threadpool(_ping_postgres), run_in_threadpool(_ping_neo4j)
        )
    return payload
