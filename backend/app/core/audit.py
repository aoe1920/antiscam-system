import re
from contextvars import ContextVar
from typing import Any, Dict, Optional

from fastapi import Depends

from backend.app.core.security import require_admin_token

SYSTEM = "system"
HIDDEN = "[đã ẩn]"

_actor: ContextVar[Optional[str]] = ContextVar("audit_actor", default=None)

_SECRET_FIELD = re.compile(r"password|token|secret|citizen|cccd|credential|authorization|api_?key", re.IGNORECASE)
_JWT = re.compile(r"\beyJ[\w-]+\.[\w-]+(?:\.[\w-]*)?")
_LONG_NUMBER = re.compile(r"(?<![\w-])\+?\d(?:[ .]?\d){8,}(?![\w-])")


def set_actor(claims: Optional[Dict[str, Any]]) -> None:
    _actor.set(str(claims.get("sub") or claims.get("phone") or "admin") if claims else "admin")


def current_actor() -> str:
    return _actor.get() or SYSTEM


async def signed_in_admin(claims: Dict[str, Any] = Depends(require_admin_token)) -> Dict[str, Any]:
    # Must stay async: a value set inside a worker thread would not reach the endpoint.
    set_actor(claims)
    return claims


def mask_phone(phone: Optional[str]) -> str:
    raw = (phone or "").strip()
    if raw.startswith("gg_"):
        return "Tài khoản Google"
    return f"{raw[:3]}****{raw[-3:]}" if len(raw) >= 9 else "****"


def scrub(value: Any) -> Any:
    """What the audit log may keep: no secrets, and long numbers only by their last three digits."""
    if isinstance(value, dict):
        return {k: HIDDEN if _SECRET_FIELD.search(str(k)) else scrub(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [scrub(v) for v in value]
    if isinstance(value, str):
        return _LONG_NUMBER.sub(lambda m: f"***{m.group(0)[-3:]}", _JWT.sub(HIDDEN, value))
    return value
