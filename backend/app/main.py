import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.v1.endpoints.admin import router as admin_router
from backend.app.api.v1.endpoints.auth import router as auth_router
from backend.app.api.v1.endpoints.disputes import router as disputes_router
from backend.app.api.v1.endpoints.graph import router as graph_router
from backend.app.api.v1.endpoints.reports import router as reports_router
from backend.app.api.v1.endpoints.sos import router as sos_router
from backend.app.api.v1.endpoints.verification import router as verification_router
from backend.app.core.config import settings
from backend.app.core.database import get_neo4j_driver
from backend.app.core.pg_store import SupabasePgStore

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.EFFECTIVE_CORS_ORIGINS,
    allow_credentials=settings.EFFECTIVE_CORS_ORIGINS != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    started_at = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started_at) * 1000.0
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"
    return response


app.include_router(verification_router, prefix=settings.API_V1_STR)
app.include_router(auth_router, prefix=f"{settings.API_V1_STR}/auth", tags=["Authentication"])
app.include_router(graph_router, prefix=settings.API_V1_STR)
app.include_router(reports_router, prefix=settings.API_V1_STR)
app.include_router(sos_router, prefix=settings.API_V1_STR)
app.include_router(disputes_router, prefix=settings.API_V1_STR)
app.include_router(admin_router, prefix=settings.API_V1_STR)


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
        import psycopg

        with psycopg.connect(dsn) as connection:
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
        payload["postgres"] = _ping_postgres()
        payload["neo4j"] = _ping_neo4j()
    return payload
