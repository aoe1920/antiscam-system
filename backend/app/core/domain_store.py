from typing import Any, Callable, Dict, List, Optional, Tuple

from backend.app.core.config import settings
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore, _failure
from backend.app.core.runtime_infra import HotLookupCache, PgConnectionPool

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None


class DatabaseNeedsUpdate(StoreUnavailable):
    """The database has not run backend/init-db/07-domains.sql yet."""


def _iso(column: str) -> str:
    return f"""to_char({column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS {column}"""


def _run(work: Callable[[Any], Any]) -> Any:
    try:
        with PgConnectionPool.connection(
            SupabasePgStore.dsn(), row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE
        ) as conn:
            with conn.cursor() as cur:
                return work(cur)
    except (psycopg.errors.UndefinedTable, psycopg.errors.UndefinedColumn) as exc:
        raise DatabaseNeedsUpdate() from exc
    except Exception as exc:
        raise _failure(exc) from exc


class DomainStore:

    @staticmethod
    def list_official() -> List[Dict[str, Any]]:
        def work(cur: Any) -> List[Dict[str, Any]]:
            cur.execute(
                f"SELECT domain, note, is_active, {_iso('updated_at')} FROM official_domains ORDER BY domain;"
            )
            return [dict(row) for row in cur.fetchall()]

        return _run(work)

    @staticmethod
    def save_official(domain: str, note: str, is_active: bool) -> Dict[str, Any]:
        def work(cur: Any) -> Dict[str, Any]:
            cur.execute(
                f"""
                INSERT INTO official_domains (domain, note, is_active)
                VALUES (%s, %s, %s)
                ON CONFLICT (domain) DO UPDATE SET
                    note = EXCLUDED.note,
                    is_active = EXCLUDED.is_active,
                    updated_at = CURRENT_TIMESTAMP
                RETURNING domain, note, is_active, {_iso('updated_at')};
                """,
                (domain, note, is_active),
            )
            return dict(cur.fetchone())

        return _run(work)

    @staticmethod
    def list_malicious(
        keyword: str = "", live_status: Optional[str] = None, limit: int = 50, offset: int = 0
    ) -> Tuple[List[Dict[str, Any]], int]:
        def work(cur: Any) -> Tuple[List[Dict[str, Any]], int]:
            wanted = (keyword, live_status, live_status)
            condition = "is_active AND strpos(domain, %s) > 0 AND (%s::text IS NULL OR live_status = %s)"
            cur.execute(f"SELECT COUNT(*) AS total FROM malicious_domains WHERE {condition};", wanted)
            total = int(cur.fetchone()["total"])
            cur.execute(
                f"""
                SELECT domain, threat_type, target_brand, live_status, {_iso('last_checked_at')},
                       {_iso('created_at')}
                FROM malicious_domains
                WHERE {condition}
                ORDER BY created_at DESC, domain
                LIMIT %s OFFSET %s;
                """,
                (*wanted, limit, offset),
            )
            return [dict(row) for row in cur.fetchall()], total

        return _run(work)

    @staticmethod
    def is_reported(domain: str) -> bool:
        def work(cur: Any) -> bool:
            cur.execute("SELECT 1 FROM malicious_domains WHERE domain = %s AND is_active LIMIT 1;", (domain,))
            return cur.fetchone() is not None

        return _run(work)

    @staticmethod
    def next_to_check(limit: int) -> List[str]:
        def work(cur: Any) -> List[str]:
            cur.execute(
                """
                SELECT domain FROM malicious_domains
                WHERE is_active
                ORDER BY last_checked_at ASC NULLS FIRST, created_at DESC
                LIMIT %s;
                """,
                (limit,),
            )
            return [row["domain"] for row in cur.fetchall()]

        return _run(work)

    @staticmethod
    def save_live_status(found: Dict[str, Optional[str]]) -> None:
        """Records the check. None means it told nothing, so the last known status stays."""

        def work(cur: Any) -> None:
            cur.executemany(
                """
                UPDATE malicious_domains
                SET live_status = COALESCE(%s, live_status), last_checked_at = CURRENT_TIMESTAMP
                WHERE domain = %s;
                """,
                [(status, domain) for domain, status in found.items()],
            )

        _run(work)
        HotLookupCache.invalidate(*(f"domain:{domain}" for domain in found))
