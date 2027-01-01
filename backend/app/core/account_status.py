import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple

from fastapi import HTTPException, status

from backend.app.core.pg_store import SupabasePgStore

USER_STORE: Dict[str, Dict[str, Any]] = {}

STATE_TTL_SEC = 60.0
QUICK_CHECK_SEC = 2.0
MAX_TRACKED_ACCOUNTS = 4096
LOCKED_MESSAGE = "Tài khoản đang bị tạm khóa hoặc cấm truy cập do vi phạm quy định"

_FIELDS = ("role", "status", "suspended_until")
_known: "OrderedDict[str, Tuple[float, Dict[str, Any]]]" = OrderedDict()
_known_guard = threading.Lock()
_lookups = ThreadPoolExecutor(max_workers=4, thread_name_prefix="sg-account")


def parse_suspended_until(raw: str) -> datetime:
    parsed = datetime.fromisoformat(raw.strip())
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def account_lock(state: Optional[Dict[str, Any]]) -> Optional[str]:
    current = (state or {}).get("status")
    if current == "banned":
        return "BANNED"
    if current != "suspended":
        return None
    try:
        until = parse_suspended_until(state.get("suspended_until") or "")
    except ValueError:
        return "SUSPENDED"
    return "SUSPENDED" if until > datetime.now(timezone.utc) else None


def _pick(record: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    return {field: record.get(field) for field in _FIELDS} if record else {}


def _keep(phone: str, state: Dict[str, Any], asked_at: float) -> None:
    _known[phone] = (asked_at + STATE_TTL_SEC, state)
    _known.move_to_end(phone)
    while len(_known) > MAX_TRACKED_ACCOUNTS:
        _known.popitem(last=False)
    stored = USER_STORE.get(phone)
    if stored and state:
        stored.update(state)


def remember_account(phone: str, record: Dict[str, Any]) -> None:
    with _known_guard:
        _keep(phone.strip(), _pick(record), time.monotonic())


def _last_known(phone: str) -> Optional[Dict[str, Any]]:
    seen = _known.get(phone)
    if seen:
        return seen[1]
    stored = USER_STORE.get(phone)
    return _pick(stored) if stored else None


def account_state(phone: str, fresh: bool = False) -> Optional[Dict[str, Any]]:
    """Role and lock of an account: {} when it does not exist, None when the database cannot tell."""
    phone = phone.strip()
    if not phone:
        return {}
    if not SupabasePgStore.is_enabled():
        return _pick(USER_STORE.get(phone))
    asked_at = time.monotonic()
    seen = _known.get(phone)
    if seen and not fresh and asked_at < seen[0]:
        return seen[1]
    try:
        state = _pick(SupabasePgStore.fetch_account(phone))
    except Exception:
        return _last_known(phone)
    with _known_guard:
        latest = _known.get(phone)
        if latest is not None and latest is not seen:
            return latest[1]
        _keep(phone, state, asked_at)
    return state


def read_account(phone: str) -> Optional[Dict[str, Any]]:
    """Always asks the database, and raises when it cannot answer."""
    return SupabasePgStore.fetch_account(phone) if SupabasePgStore.is_enabled() else USER_STORE.get(phone)


def quick_account_state(phone: str) -> Optional[Dict[str, Any]]:
    """For SOS: a slow database must not hold the alert back."""
    try:
        return _lookups.submit(account_state, phone).result(timeout=QUICK_CHECK_SEC)
    except TimeoutError:
        return _last_known(phone.strip())


def refuse_locked(state: Optional[Dict[str, Any]], message: str = LOCKED_MESSAGE) -> None:
    lock = account_lock(state)
    if lock:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": f"ACCOUNT_{lock}", "message": message},
        )


def ensure_account_active(
    phone: str,
    message: str = LOCKED_MESSAGE,
    quick: bool = False,
    fresh: bool = False,
) -> Optional[Dict[str, Any]]:
    state = quick_account_state(phone) if quick else account_state(phone, fresh=fresh)
    refuse_locked(state, message)
    return state


def admin_role_revoked(phone: str) -> bool:
    state = quick_account_state(phone)
    return bool(state) and (state["role"] != "admin" or account_lock(state) is not None)
