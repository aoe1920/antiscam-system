from typing import Any, Dict, List

from backend.app.core.config import settings
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.services.repositories import LookupRepository

try:
    from psycopg.rows import dict_row
except ImportError:
    dict_row = None

KIND_LABELS = {
    "phone_number": "Số điện thoại",
    "bank_account": "Số tài khoản",
    "domain": "Đường dẫn",
    "url": "Đường dẫn",
    "vietqr": "Mã QR chuyển khoản",
    "social_profile": "Trang mạng xã hội",
    "image": "Ảnh",
    "receipt_image": "Ảnh biên lai",
    "audio_call": "Cuộc gọi",
    "voice_note": "Ghi âm",
}


def _public(row: Dict[str, Any]) -> Dict[str, Any]:
    kind = str(row["entity_type"])
    return {
        "entity_type": kind,
        "label": KIND_LABELS.get(kind, "Tin nhắn, bài đăng"),
        "risk_level": row["risk_level"],
        "created_at": row["created_at"],
    }


def danger_history(phone: str, limit: int) -> List[Dict[str, Any]]:
    """Kind, level and time of dangerous results only. What was checked never leaves the database."""
    dsn = SupabasePgStore.dsn()
    if not dsn:
        rows = [r for r in list(LookupRepository.HISTORY) if r.get("user_id") == phone and r["risk_level"] == "CRITICAL"]
        return [_public(r) for r in rows[:limit]]
    try:
        with PgConnectionPool.connection(dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT h.entity_type, h.risk_level, h.created_at::text AS created_at
                    FROM lookup_history h JOIN users u ON u.id = h.user_id
                    WHERE u.phone = %s AND h.risk_level = 'CRITICAL'
                    ORDER BY h.created_at DESC
                    LIMIT %s;
                    """,
                    (phone, limit),
                )
                return [_public(r) for r in cur.fetchall()]
    except Exception as exc:
        raise StoreUnavailable() from exc
