import re
import unicodedata
import uuid
from datetime import datetime
from typing import Any, Dict, List, NamedTuple, Optional, Tuple

from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore, _failure
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.services.repositories import LookupRepository, normalize_user_key

try:
    from psycopg.rows import dict_row
except ImportError:
    dict_row = None

TYPE_WORDS = {
    "phone_number": "sdt",
    "bank_account": "stk",
    "qr_code": "qr",
    "vietqr": "qr",
    "domain": "link",
    "url": "link",
    "text": "noi dung",
    "content_text": "noi dung",
    "post_content": "noi dung",
    "voice_note": "noi dung",
    "audio_call": "noi dung",
}
LEVEL_WORDS = {"CAUTION": "than trong", "HIGH_RISK": "nguy co cao", "CRITICAL": "nguy hiem"}

# Vietnamese accents once a letter is split from its marks.
_MARKS = f"[{chr(0x300)}-{chr(0x36F)}]"


def _cases(column: str, words: Dict[str, str]) -> str:
    return f"CASE {column} " + " ".join(f"WHEN '{key}' THEN '{word}'" for key, word in words.items())


_SQL = f"""
    SELECT h.id::text AS id, h.user_id::text AS user_id, h.channel, h.entity_type, h.entity_value, h.credit_score,
           h.risk_level, h.penalty_breakdown, h.what_if_text, h.created_at::text AS created_at
    FROM lookup_history h
    CROSS JOIN LATERAL (
        SELECT lower(translate(regexp_replace(normalize(h.entity_value, NFD), %(marks)s::text, '', 'g'), 'Đđ', 'dd'))
               || ' ' || {_cases('h.entity_type', TYPE_WORDS)} ELSE '' END
               || ' ' || {_cases('h.risk_level', LEVEL_WORDS)}
                         ELSE CASE WHEN h.penalty_breakdown->>'is_whitelisted' = 'true' THEN 'an toan' ELSE 'chua ro' END END
               AS words,
               regexp_replace(h.entity_value, '[^0-9]', '', 'g') AS digits
    ) line
    WHERE h.user_id = (SELECT id FROM users WHERE id::text = %(owner)s OR phone = %(owner)s LIMIT 1)
      AND (%(before_time)s::timestamptz IS NULL OR (h.created_at, h.id) < (%(before_time)s::timestamptz, %(before_id)s::uuid))
      AND (
          (%(digits)s::text <> '' AND strpos(line.digits, %(digits)s::text) > 0)
          OR NOT EXISTS (SELECT 1 FROM unnest(%(words)s::text[]) AS w WHERE strpos(line.words, w) = 0)
      )
    ORDER BY h.created_at DESC, h.id DESC
    LIMIT %(limit)s;
"""


class Place(NamedTuple):
    time: datetime
    id: str


def fold(text: str) -> str:
    plain = re.sub(_MARKS, "", unicodedata.normalize("NFD", text))
    return plain.translate({ord("đ"): "d", ord("Đ"): "d"}).lower()


def _terms(query: str) -> Tuple[List[str], str]:
    compact = re.sub(r"[\s.\-]", "", query)
    return fold(query).split(), compact if re.fullmatch(r"[0-9]{3,}", compact) else ""


def _place(item: Dict[str, Any]) -> Place:
    return Place(datetime.fromisoformat(item["created_at"]), item["id"])


def cursor_after(item: Dict[str, Any]) -> str:
    return f"{item['created_at']}|{item['id']}"


def read_cursor(cursor: str) -> Place:
    """Raises ValueError when the cursor is not one this server gave out."""
    time, _, item_id = cursor.partition("|")
    place = Place(datetime.fromisoformat(time), str(uuid.UUID(item_id)))
    if place.time.tzinfo is None:
        raise ValueError("cursor without a time zone")
    return place


def _matches(item: Dict[str, Any], words: List[str], digits: str) -> bool:
    if digits and digits in re.sub(r"[^0-9]", "", item["entity_value"]):
        return True
    level = LEVEL_WORDS.get(item["risk_level"]) or ("an toan" if item.get("is_whitelisted") else "chua ro")
    line = f"{fold(item['entity_value'])} {TYPE_WORDS.get(item['entity_type'], '')} {level}"
    return all(word in line for word in words)


def _stored(owner: str, words: List[str], digits: str, before: Optional[Place], limit: int) -> List[Dict[str, Any]]:
    dsn = SupabasePgStore.dsn()
    if not dsn:
        return []
    params = {
        "marks": _MARKS,
        "owner": owner,
        "words": words,
        "digits": digits,
        "before_time": before.time.isoformat() if before else None,
        "before_id": before.id if before else None,
        "limit": limit,
    }
    try:
        with PgConnectionPool.connection(dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
            with conn.cursor() as cur:
                cur.execute(_SQL, params)
                return [SupabasePgStore._history_item(dict(row)) for row in cur.fetchall()]
    except Exception as exc:
        raise _failure(exc) from exc


def search(user_id: str, limit: int, query: str = "", cursor: Optional[str] = None) -> Tuple[List[Dict[str, Any]], Optional[str]]:
    """One page of an account's own history, newest first, and the cursor of the next page."""
    owner = normalize_user_key(user_id)
    if not owner:
        return [], None
    words, digits = _terms(query)
    before = read_cursor(cursor) if cursor else None
    stored = _stored(owner, words, digits, before, limit + 1)
    newest = _place(stored[0]) if stored else None
    # Checks made a moment ago may not be in the database yet.
    waiting = [
        item
        for item in list(LookupRepository.HISTORY)
        if item.get("user_id") == owner
        and (newest is None or _place(item) > newest)
        and (before is None or _place(item) < before)
        and _matches(item, words, digits)
    ]
    found = sorted(waiting, key=_place, reverse=True) + stored
    page = found[:limit]
    return page, cursor_after(page[-1]) if len(found) > limit else None
