import time
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.api.v1.endpoints.verification import router as verification_router
from backend.app.api.v1.endpoints.auth import router as auth_router
from backend.app.api.v1.endpoints.graph import router as graph_router
from backend.app.api.v1.endpoints.reports import router as reports_router
from backend.app.api.v1.endpoints.sos import router as sos_router
from backend.app.api.v1.endpoints.disputes import router as disputes_router
from backend.app.api.v1.endpoints.admin import router as admin_router

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    docs_url="/docs",
    redoc_url="/redoc"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    start_time = time.perf_counter()
    response = await call_next(request)
    process_time = (time.perf_counter() - start_time) * 1000.0
    response.headers["X-Process-Time-Ms"] = f"{process_time:.2f}"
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


@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "service": "antiscam-backend",
        "version": "1.0.0"
    }


@app.get("/keepalive", tags=["Health"])
async def keepalive_ping(db: bool = False):
    """
    Endpoint siêu nhẹ cho UptimeRobot / Cron-job ping mỗi 10 phút giữ Render Free thức 24/7.
    Khi truyền ?db=true (1 lần/ngày), đồng thời giữ ấm luôn cả Supabase và Neo4j AuraDB.
    """
    db_state = {}
    if db:
        from backend.app.core.database import get_neo4j_driver
        from backend.app.core.pg_store import SupabasePgStore

        dsn = SupabasePgStore._dsn()
        if dsn:
            try:
                import psycopg
                with psycopg.connect(dsn) as conn:
                    with conn.cursor() as cur:
                        cur.execute("SELECT 1;")
                db_state["supabase"] = "awake"
            except Exception:
                db_state["supabase"] = "error"

        drv = get_neo4j_driver()
        if drv is not None:
            try:
                db_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
                with drv.session(**db_kwargs) as session:
                    session.run("RETURN 1").consume()
                db_state["neo4j"] = "awake"
            except Exception:
                db_state["neo4j"] = "error"

    return {
        "status": "awake",
        "service": "smartguard-hcmus",
        "db_keepalive": db_state if db else "skipped",
    }

@app.get("/keepalive", tags=["Health"])
async def keepalive():
    """Lightweight ping touching PostgreSQL (Supabase) and Neo4j AuraDB so free-tier DBs stay awake."""
    import os
    from backend.app.core.database import get_db_session, get_neo4j_driver

    pg_status = "skipped"
    neo4j_status = "skipped"

    if not os.getenv("PYTEST_CURRENT_TEST"):
        try:
            async for session in get_db_session():
                if session is not None:
                    from sqlalchemy import text
                    await session.execute(text("SELECT 1"))
                    pg_status = "alive"
                break
        except Exception as exc:
            pg_status = f"error: {type(exc).__name__}"

        try:
            driver = get_neo4j_driver()
            if driver is not None:
                db_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
                with driver.session(**db_kwargs) as neo_session:
                    neo_session.run("RETURN 1 AS ok").single()
                neo4j_status = "alive"
        except Exception as exc:
            neo4j_status = f"error: {type(exc).__name__}"

    return {
        "status": "ok",
        "service": "antiscam-backend",
        "postgres": pg_status,
        "neo4j": neo4j_status,
    }

@app.get("/api/v1/mock/verify-demo", tags=["Mock"])
async def mock_verify_demo(account_number: str = "1029384756"):
    return {
        "success": True,
        "data": {
            "entity_value": account_number,
            "entity_type": "bank_account",
            "credit_score": 18.5,
            "risk_level": "CRITICAL",
            "penalty_breakdown": {
                "graph_penalty": 40.0,
                "payment_penalty": 25.0,
                "psychology_penalty": 16.5,
                "image_penalty": 0.0
            },
            "what_if_scenarios": [
                "Bước 1: Đối tượng tạo áp lực khan hiếm phòng trọ, yêu cầu chuyển cọc 1 triệu trong 15 phút.",
                "Bước 2: Sau khi nạn nhân chuyển khoản, đối tượng cắt liên lạc hoặc yêu cầu nạp thêm tiền làm hợp đồng.",
                "Bước 3: Chặn số điện thoại, khóa tài khoản Facebook/Zalo và xóa toàn bộ tin nhắn."
            ]
        }
    }
