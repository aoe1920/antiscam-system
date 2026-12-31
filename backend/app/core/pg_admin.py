import json
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from backend.app.core.pg_store import PgConnectionPool, StoreUnavailable, SupabasePgStore, _failure, dict_row, psycopg


class SchemaOutdated(StoreUnavailable):
    """The database has not been given the newest SQL file yet."""


_DISPUTE_COLUMNS = """
    d.id::text AS dispute_id, d.report_id::text AS report_id, d.applicant_name, d.applicant_phone,
    d.reason, d.citizen_id_front_url, d.citizen_id_back_url, d.bank_confirmation_url, d.status,
    d.resolution_note, d.deadline_at::text AS deadline_at, d.resolved_at::text AS resolved_at,
    d.created_at::text AS created_at
"""

_ACCENTED = "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ"
_PLAIN = "a" * 17 + "e" * 11 + "i" * 5 + "o" * 17 + "u" * 11 + "y" * 5 + "d"
_USER_STATUS = "CASE WHEN status = 'suspended' AND suspended_until <= CURRENT_TIMESTAMP THEN 'active' ELSE status END"
_USER_COLUMNS = f"""
    id::text AS user_id, full_name, phone, role, {_USER_STATUS} AS status,
    suspended_until::text AS suspended_until, created_at::text AS created_at
"""


def _is_uuid(value: Any) -> bool:
    try:
        UUID(str(value))
    except ValueError:
        return False
    return True


class AdminPgStore:
    """Queries behind the admin pages and the applicant's own dispute pages."""

    @classmethod
    def _run(cls, sql: str, params: tuple = ()) -> List[Dict[str, Any]]:
        try:
            with PgConnectionPool.connect(SupabasePgStore.dsn(), autocommit=True, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(sql, params)
                    return [dict(row) for row in cur.fetchall()]
        except (psycopg.errors.UndefinedColumn, psycopg.errors.UndefinedTable) as exc:
            raise SchemaOutdated() from exc
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def list_users(cls, name: str, phone: str, status: str, page: int, page_size: int) -> Tuple[List[Dict[str, Any]], int]:
        """name comes without accents and in lower case; an empty filter keeps everyone."""

        def _contains(text: str) -> str:
            return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"

        conditions, params = [], []
        if name:
            conditions.append("translate(lower(full_name), %s, %s) LIKE %s")
            params += [_ACCENTED, _PLAIN, _contains(name)]
        if phone:
            conditions.append("phone LIKE %s")
            params.append(_contains(phone))
        if status:
            conditions.append(f"{_USER_STATUS} = %s")
            params.append(status)
        where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
        total = cls._run(f"SELECT COUNT(*) AS total FROM users {where};", tuple(params))[0]["total"]
        rows = cls._run(
            f"SELECT {_USER_COLUMNS} FROM users {where} ORDER BY created_at DESC, id LIMIT %s OFFSET %s;",
            (*params, page_size, (page - 1) * page_size),
        )
        return rows, total

    @classmethod
    def find_user(cls, user_id: str) -> Optional[Dict[str, Any]]:
        if not SupabasePgStore.is_enabled() or not _is_uuid(user_id):
            return None
        rows = cls._run(f"SELECT {_USER_COLUMNS} FROM users WHERE id = %s::uuid LIMIT 1;", (user_id,))
        return rows[0] if rows else None

    @classmethod
    def disputes_of(cls, phone: str) -> List[Dict[str, Any]]:
        if not SupabasePgStore.is_enabled():
            return []
        return cls._run(
            f"""
            SELECT {_DISPUTE_COLUMNS}
            FROM disputes d JOIN users u ON u.id = d.applicant_id
            WHERE u.phone = %s
            ORDER BY d.created_at DESC
            LIMIT 50;
            """,
            (phone,),
        )

    @classmethod
    def dispute_owner(cls, dispute_id: str) -> Optional[str]:
        if not SupabasePgStore.is_enabled() or not _is_uuid(dispute_id):
            return None
        rows = cls._run(
            "SELECT u.phone FROM disputes d JOIN users u ON u.id = d.applicant_id WHERE d.id = %s::uuid LIMIT 1;",
            (dispute_id,),
        )
        return rows[0]["phone"] if rows else None

    @classmethod
    def disputes_with_old_documents(cls, settled_before: datetime) -> List[Dict[str, Any]]:
        if not SupabasePgStore.is_enabled():
            return []
        return cls._run(
            f"""
            SELECT {_DISPUTE_COLUMNS}
            FROM disputes d
            WHERE d.resolved_at < %s AND d.citizen_id_front_url LIKE 'disputes/%%'
            ORDER BY d.resolved_at ASC
            LIMIT 20;
            """,
            (settled_before,),
        )

    @classmethod
    def forget_documents(cls, dispute_id: str) -> None:
        if not SupabasePgStore.is_enabled() or not _is_uuid(dispute_id):
            return
        cls._run(
            """
            UPDATE disputes
            SET citizen_id_front_url = '', citizen_id_back_url = '', bank_confirmation_url = NULL
            WHERE id = %s::uuid
            RETURNING id::text AS dispute_id;
            """,
            (dispute_id,),
        )

    @classmethod
    def receipt_reading(cls, report_id: str) -> Optional[Dict[str, Any]]:
        if not _is_uuid(report_id):
            return None
        rows = cls._run(
            """
            SELECT receipt_check, receipt_checked_at::text AS checked_at
            FROM evidence_attachments
            WHERE report_id = %s::uuid
            ORDER BY created_at ASC
            LIMIT 1;
            """,
            (report_id,),
        )
        if not rows or not rows[0]["receipt_check"]:
            return None
        return {**rows[0]["receipt_check"], "checked_at": rows[0]["checked_at"]}

    @classmethod
    def save_receipt_reading(cls, report_id: str, reading: Dict[str, Any]) -> None:
        kept = {field: reading[field] for field in ("account", "also_written")}
        cls._run(
            """
            UPDATE evidence_attachments
            SET receipt_check = %s::jsonb, receipt_checked_at = %s::timestamptz
            WHERE id = (
                SELECT id FROM evidence_attachments WHERE report_id = %s::uuid ORDER BY created_at ASC LIMIT 1
            )
            RETURNING id::text AS id;
            """,
            (json.dumps(kept), reading["checked_at"], report_id),
        )
