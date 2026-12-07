from typing import Any, AsyncGenerator, Optional
from backend.app.core.config import settings

# Optional DB drivers so local dev & CI run cleanly without external containers
try:
    from neo4j import GraphDatabase
except ImportError:
    GraphDatabase = None  # type: ignore

try:
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
except ImportError:
    AsyncSession = None  # type: ignore
    async_sessionmaker = None  # type: ignore
    create_async_engine = None  # type: ignore

_neo4j_driver: Optional[Any] = None
_async_engine: Optional[Any] = None
_async_session_factory: Optional[Any] = None


def get_neo4j_driver() -> Optional[Any]:
    """Return a cached Neo4j driver if available and configured, else None."""
    global _neo4j_driver
    if _neo4j_driver is not None:
        return _neo4j_driver
    if GraphDatabase is None or not settings.NEO4J_URI:
        return None
    try:
        driver = GraphDatabase.driver(
            settings.NEO4J_URI,
            auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD),
            connection_timeout=1.5,
        )
        _neo4j_driver = driver
        return _neo4j_driver
    except Exception:
        return None


async def get_db_session() -> AsyncGenerator[Optional[Any], None]:
    """Yield an async SQLAlchemy session when configured, or None in mock/CI mode."""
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
