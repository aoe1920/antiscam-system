import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, Optional
from fastapi import Header, HTTPException, status
from backend.app.core.account_status import ensure_account_active
from backend.app.core.config import settings

def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000)
    return f"{salt}:{key.hex()}"

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        salt, expected_key = hashed_password.split(":")
        key = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 100000)
        return hmac.compare_digest(key.hex(), expected_key)
    except Exception:
        return False

def _b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("utf-8").rstrip("=")

def _b64decode(s: str) -> bytes:
    padding = "=" * ((4 - len(s) % 4) % 4)
    return base64.urlsafe_b64decode(s + padding)

def create_access_token(data: Dict[str, Any], expires_delta: Optional[int] = None) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    now_ts = int(time.time())
    expire = now_ts + (expires_delta or settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)
    payload = {**data, "iat": now_ts, "exp": expire}

    seg_header = _b64encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    seg_payload = _b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{seg_header}.{seg_payload}".encode("utf-8")

    signature = hmac.new(settings.EFFECTIVE_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    seg_sig = _b64encode(signature)
    return f"{seg_header}.{seg_payload}.{seg_sig}"

def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        if not token or len(token) > 4096:
            return None
        parts = token.split(".")
        if len(parts) != 3:
            return None
        seg_header, seg_payload, seg_sig = parts
        header = json.loads(_b64decode(seg_header).decode("utf-8"))
        if not isinstance(header, dict) or header.get("alg") != "HS256":
            return None
        signing_input = f"{seg_header}.{seg_payload}".encode("utf-8")
        expected_sig = hmac.new(settings.EFFECTIVE_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64decode(seg_sig)
        if not hmac.compare_digest(actual_sig, expected_sig):
            return None
        payload = json.loads(_b64decode(seg_payload).decode("utf-8"))
        if not isinstance(payload, dict):
            return None
        exp = payload.get("exp")
        if not isinstance(exp, (int, float)) or exp < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def require_admin_token(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    if not authorization or not authorization.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "ADMIN_TOKEN_REQUIRED", "message": "Yêu cầu đăng nhập tài khoản quản trị viên"},
        )
    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_AUTH_HEADER", "message": "Định dạng Bearer token không hợp lệ"},
        )
    token = authorization.split("Bearer ", 1)[1].strip()
    claims = decode_access_token(token)
    if not claims:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "TOKEN_EXPIRED_OR_INVALID", "message": "Token không hợp lệ hoặc đã hết hạn"},
        )
    is_admin = claims.get("role") == "admin"
    if is_admin:
        state = ensure_account_active(str(claims.get("phone") or ""))
        is_admin = state is None or state.get("role") == "admin"
    if not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ADMIN_REQUIRED", "message": "Tài khoản không có quyền quản trị hệ thống"},
        )
    return claims


def optional_active_caller(authorization: Optional[str] = Header(None)) -> Optional[str]:
    """Signing in stays optional, but the token of a locked account is refused."""
    if authorization and authorization.startswith("Bearer "):
        claims = decode_access_token(authorization.split("Bearer ", 1)[1].strip())
        ensure_account_active(str((claims or {}).get("phone") or ""))
    return authorization
