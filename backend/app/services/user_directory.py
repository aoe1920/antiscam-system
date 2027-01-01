import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

from backend.app.core.account_status import USER_STORE, account_lock
from backend.app.core.audit import mask_phone
from backend.app.core.pg_admin import AdminPgStore
from backend.app.core.pg_store import SupabasePgStore

STATUSES = ("active", "suspended", "banned")


def _plain(text: str) -> str:
    letters = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return " ".join("".join(c for c in letters if not unicodedata.combining(c)).split())


def _split_query(query: str) -> Tuple[str, str]:
    """(name, phone): a search made of digits looks for a phone number."""
    digits = re.sub(r"[\s.\-()]", "", query)
    if re.fullmatch(r"\+?\d+", digits):
        return "", re.sub(r"^(?:\+84|84(?=\d{9}$))", "0", digits)
    return _plain(query), ""


def _status_now(user: Dict[str, Any]) -> str:
    if account_lock(user) is None:
        return "active"
    return user["status"]


def _row(user: Dict[str, Any], me: str) -> Dict[str, Any]:
    status = _status_now(user)
    return {
        "user_id": user["user_id"],
        "full_name": user.get("full_name") or "",
        "phone_masked": mask_phone(user.get("phone")),
        "role": user.get("role") or "user",
        "status": status,
        "suspended_until": user.get("suspended_until") if status == "suspended" else None,
        "created_at": user.get("created_at"),
        "is_me": bool(me) and user.get("phone") == me,
    }


def search_users(query: str, status: str, page: int, page_size: int, me: str = "") -> Tuple[List[Dict[str, Any]], int]:
    name, phone = _split_query(query.strip())
    if SupabasePgStore.is_enabled():
        rows, total = AdminPgStore.list_users(name, phone, status, page, page_size)
    else:
        found = [
            user
            for user in list(USER_STORE.values())
            if name in _plain(user.get("full_name") or "")
            and phone in str(user.get("phone") or "")
            and status in ("", _status_now(user))
        ]
        found.sort(key=lambda user: str(user.get("created_at") or ""), reverse=True)
        rows, total = found[(page - 1) * page_size : page * page_size], len(found)
    return [_row(user, me) for user in rows], total


def phone_of(user_id: str) -> Optional[str]:
    user = AdminPgStore.find_user(user_id) or next(
        (u for u in list(USER_STORE.values()) if u.get("user_id") == user_id), None
    )
    return user["phone"] if user else None
