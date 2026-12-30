import os
import threading
import time
from contextlib import suppress
from typing import Any, AsyncGenerator, Optional
from backend.app.core.config import settings

try:
    from neo4j import GraphDatabase
except ImportError:
    GraphDatabase = None

try:
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
except ImportError:
    AsyncSession = None
    async_sessionmaker = None
    create_async_engine = None

NEO4J_RETRY_SEC = 30.0

_neo4j_driver: Optional[Any] = None
_neo4j_retry_at: float = 0.0
_neo4j_lock = threading.Lock()
_async_engine: Optional[Any] = None
_async_session_factory: Optional[Any] = None


def is_neo4j_configured() -> bool:
    if os.getenv("PYTEST_CURRENT_TEST"):
        return False
    return bool(settings.NEO4J_URI) and "NEO4J_URI" in settings.model_fields_set


def get_neo4j_driver() -> Optional[Any]:
    global _neo4j_driver, _neo4j_retry_at
    if _neo4j_driver is not None:
        return _neo4j_driver
    if GraphDatabase is None or not settings.NEO4J_URI or os.getenv("PYTEST_CURRENT_TEST"):
        return None
    if time.monotonic() < _neo4j_retry_at or not _neo4j_lock.acquire(blocking=False):
        return None
    driver = None
    try:
        if _neo4j_driver is None and time.monotonic() >= _neo4j_retry_at:
            driver = GraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.EFFECTIVE_NEO4J_USER, settings.NEO4J_PASSWORD),
                connection_timeout=3.0,
            )
            driver.verify_connectivity()
            _neo4j_driver = driver
    except Exception:
        _neo4j_retry_at = time.monotonic() + (NEO4J_RETRY_SEC if is_neo4j_configured() else float("inf"))
        with suppress(Exception):
            driver.close()
    finally:
        _neo4j_lock.release()
    return _neo4j_driver


async def get_db_session() -> AsyncGenerator[Optional[Any], None]:
    global _async_engine, _async_session_factory
    if create_async_engine is None or async_sessionmaker is None:
        yield None
        return

    if _async_engine is None:
        try:
            _async_engine = create_async_engine(settings.SQLALCHEMY_DATABASE_URI, pool_pre_ping=True)
            _async_session_factory = async_sessionmaker(_async_engine, expire_on_commit=False)
        except Exception:
            yield None
            return

    async with _async_session_factory() as session:
        yield session
