import uuid
from typing import Any, Dict, List, Optional, Sequence, Tuple

from backend.app.core.config import settings
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool


class RelatedEntitiesUnavailable(StoreUnavailable):
    """The database has not run 03-report-entities.sql."""


def _uuid(value: Any) -> Optional[str]:
    try:
        return str(uuid.UUID(str(value)))
    except ValueError:
        return None


class ReportEntityStore:
    """Methods taking a cursor join the caller's transaction. Rows are read by position."""

    @staticmethod
    def ready(cur: Any) -> bool:
        cur.execute("SELECT to_regclass('report_entities');")
        row = cur.fetchone()
        return bool(row and row[0])

    @classmethod
    def save_reporter(cls, cur: Any, report_id: str, reporter: Optional[str]) -> None:
        if reporter and cls.ready(cur):
            cur.execute("UPDATE scam_reports SET reporter_hash = %s WHERE id = %s::uuid;", (reporter, report_id))

    @classmethod
    def related(cls, cur: Any, report_id: str) -> List[Tuple[str, str]]:
        if not cls.ready(cur):
            return []
        cur.execute(
            "SELECT entity_type, entity_value FROM report_entities WHERE report_id = %s::uuid ORDER BY created_at, entity_value;",
            (report_id,),
        )
        return [(row[0], row[1]) for row in cur.fetchall()]

    @classmethod
    def replace(cls, cur: Any, report_id: str, related: Sequence[Tuple[str, str]]) -> List[Tuple[str, str]]:
        """Stores the confirmed list and returns the entities that are no longer in it."""
        if not cls.ready(cur):
            if related:
                raise RelatedEntitiesUnavailable()
            return []
        before = cls.related(cur, report_id)
        if before:
            cur.execute("DELETE FROM report_entities WHERE report_id = %s::uuid;", (report_id,))
        for entity_type, value in related:
            cur.execute(
                """
                INSERT INTO report_entities (report_id, entity_type, entity_value)
                VALUES (%s::uuid, %s, %s)
                ON CONFLICT DO NOTHING;
                """,
                (report_id, entity_type, value),
            )
        return [entity for entity in before if entity not in related]

    @classmethod
    def named_in_approved_report(cls, cur: Any, entity_type: str, entity_value: str) -> bool:
        if not cls.ready(cur):
            return False
        cur.execute(
            """
            SELECT 1
            FROM report_entities re
            JOIN scam_reports sr ON sr.id = re.report_id
            WHERE re.entity_type = %s AND re.entity_value = %s AND sr.status = 'APPROVED'
            LIMIT 1;
            """,
            (entity_type, entity_value),
        )
        return cur.fetchone() is not None

    @classmethod
    def count_approved(cls, entity_value: str) -> Optional[int]:
        """How many approved reports name this value. None when the database cannot say."""
        dsn = SupabasePgStore.dsn()
        if not dsn:
            return None
        try:
            with PgConnectionPool.connection(dsn, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    sources = ["scam_reports sr WHERE sr.entity_value = %s"]
                    if cls.ready(cur):
                        sources.append("report_entities re JOIN scam_reports sr ON sr.id = re.report_id WHERE re.entity_value = %s")
                    total = 0
                    for source in sources:
                        cur.execute(f"SELECT COUNT(*) FROM {source} AND sr.status = 'APPROVED';", (entity_value,))
                        total += cur.fetchone()[0]
                    return total or None
        except Exception:
            return None

    @classmethod
    def attach(cls, reports: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Adds the confirmed entities to reports read from the database, or raises when they cannot be read."""
        dsn = SupabasePgStore.dsn()
        ids = [report_id for report_id in (_uuid(r["report_id"]) for r in reports) if report_id]
        if not dsn or not ids:
            return reports
        related: Dict[str, List[Dict[str, str]]] = {}
        reporters: Dict[str, Optional[str]] = {}
        try:
            with PgConnectionPool.connect(dsn) as conn:
                with conn.cursor() as cur:
                    if not cls.ready(cur):
                        return reports
                    cur.execute(
                        """
                        SELECT sr.id::text, sr.reporter_hash, re.entity_type, re.entity_value
                        FROM scam_reports sr
                        LEFT JOIN report_entities re ON re.report_id = sr.id
                        WHERE sr.id = ANY(%s::uuid[])
                        ORDER BY re.created_at, re.entity_value;
                        """,
                        (ids,),
                    )
                    for report_id, reporter, entity_type, value in cur.fetchall():
                        reporters[report_id] = reporter
                        if entity_type:
                            related.setdefault(report_id, []).append({"entity_type": entity_type, "entity_value": value})
        except Exception as exc:
            raise StoreUnavailable() from exc
        for report in reports:
            report["related_entities"] = related.get(str(report["report_id"]), [])
            report["reporter_hash"] = reporters.get(str(report["report_id"]))
        return reports
