import hashlib
import json
import threading
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Header, status
from backend.app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    GoogleAuthRequest,
    GenericAuthResponse
)
from backend.app.core.account_status import USER_STORE, ensure_account_active, read_account, refuse_locked
from backend.app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token
)
from backend.app.core.config import settings
from backend.app.core.pg_store import EmailInUse, SupabasePgStore

router = APIRouter()

_REGISTER_LOCK = threading.Lock()


def verify_google_id_token(credential: str) -> Dict[str, Any]:
    url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": credential.strip()})
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            info = json.loads(resp.read().decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_GOOGLE_TOKEN", "message": "Không xác thực được phiên đăng nhập Google"},
        )
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_GOOGLE_ISSUER", "message": "Nguồn phát hành token Google không hợp lệ"},
        )
    if str(info.get("email_verified", "")).lower() != "true" or not info.get("email"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNVERIFIED_GOOGLE_EMAIL", "message": "Tài khoản Google chưa xác thực địa chỉ email"},
        )
    expected_client = (settings.GOOGLE_CLIENT_ID or "").strip()
    if expected_client and info.get("aud") != expected_client:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "GOOGLE_AUDIENCE_MISMATCH", "message": "Token Google không thuộc ứng dụng SmartGuard"},
        )
    return info


def _session_data(user: Dict[str, Any]) -> Dict[str, Any]:
    minutes = settings.ACCESS_TOKEN_EXPIRE_MINUTES if user["role"] == "admin" else settings.USER_TOKEN_EXPIRE_MINUTES
    return {
        "access_token": create_access_token(
            data={"sub": user["user_id"], "phone": user["phone"], "role": user["role"]},
            expires_delta=minutes * 60,
        ),
        "token_type": "bearer",
        "expires_in": minutes * 60,
        "user": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "phone": user["phone"],
            "role": user["role"],
        },
    }


def _google_session_data(user: Dict[str, Any]) -> Dict[str, Any]:
    data = _session_data(user)
    data["user"]["email"] = user.get("email")
    return data


@router.get("/oauth-config", response_model=GenericAuthResponse)
async def get_oauth_config():
    cid = (settings.GOOGLE_CLIENT_ID or "").strip()
    return GenericAuthResponse(
        success=True,
        data={"google_enabled": bool(cid), "google_client_id": cid or None},
    )


@router.post("/google", response_model=GenericAuthResponse)
def login_with_google(payload: GoogleAuthRequest):
    info = verify_google_id_token(payload.credential)
    email = str(info["email"]).strip().lower()[:100]
    sub = str(info.get("sub") or email)
    full_name = str(info.get("name") or email.split("@", 1)[0]).strip()[:100] or "Người dùng Google"

    user = next((u for u in list(USER_STORE.values()) if str(u.get("email") or "").lower() == email), None)
    if not user:
        user = SupabasePgStore.get_user_by_email(email, strict=True)
        if user:
            user = USER_STORE.setdefault(user["phone"], user)

    if not user:
        synthetic_phone = "gg_" + hashlib.sha256(sub.encode("utf-8")).hexdigest()[:12]
        existing_by_key = USER_STORE.get(synthetic_phone) or SupabasePgStore.get_user_by_phone(
            synthetic_phone, strict=True
        )
        if existing_by_key:
            user = USER_STORE.setdefault(synthetic_phone, existing_by_key)
        else:
            now_iso = datetime.now(timezone.utc).isoformat()
            user = {
                "user_id": str(uuid.uuid4()),
                "full_name": full_name,
                "phone": synthetic_phone,
                "email": email,
                "hashed_password": "google_oauth_account",
                "role": "user",
                "status": "active",
                "suspended_until": None,
                "created_at": now_iso,
            }
            SupabasePgStore.upsert_user(user)
            user = SupabasePgStore.get_user_by_phone(synthetic_phone, strict=True) or user
            USER_STORE[synthetic_phone] = user

    ensure_account_active(user["phone"], fresh=True)

    return GenericAuthResponse(
        success=True,
        data=_google_session_data(user),
        message="Đăng nhập Google thành công",
    )

@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=GenericAuthResponse)
def register(payload: UserRegisterRequest):
    requested_role = (payload.role or "user").strip().lower()
    if requested_role not in ("user", "guardian"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ROLE_ESCALATION_FORBIDDEN", "message": "Không được phép tự đăng ký quyền quản trị viên"},
        )

    clean_phone = payload.phone.strip()
    existing_ram = USER_STORE.get(clean_phone)
    existing_pg = SupabasePgStore.get_user_by_phone(clean_phone, strict=True)
    if existing_ram and existing_ram.get("hashed_password") != "unclaimed_mobile_account":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "PHONE_ALREADY_EXISTS", "message": "Số điện thoại đã được đăng ký"}
        )
    if existing_pg and existing_pg.get("hashed_password") != "unclaimed_mobile_account":
        USER_STORE[clean_phone] = existing_pg
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "PHONE_ALREADY_EXISTS", "message": "Số điện thoại đã được đăng ký"}
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    refuse_locked(existing_pg or existing_ram)
    user_record = {
        "user_id": (existing_pg or {}).get("user_id") or str(uuid.uuid4()),
        "full_name": payload.full_name.strip(),
        "phone": clean_phone,
        "email": payload.email,
        "hashed_password": hash_password(payload.password),
        "role": requested_role,
        "status": "active",
        "suspended_until": None,
        "created_at": now_iso
    }
    try:
        user_id = SupabasePgStore.upsert_user(user_record)
    except EmailInUse:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "EMAIL_ALREADY_EXISTS", "message": "Email đã được dùng cho tài khoản khác"}
        )
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "PHONE_ALREADY_EXISTS", "message": "Số điện thoại đã được đăng ký"}
        )
    user_record["user_id"] = user_id
    with _REGISTER_LOCK:
        known = USER_STORE.get(clean_phone)
        if known and known.get("hashed_password") != "unclaimed_mobile_account" and known["user_id"] != user_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "PHONE_ALREADY_EXISTS", "message": "Số điện thoại đã được đăng ký"}
            )
        USER_STORE[clean_phone] = user_record

    return GenericAuthResponse(
        success=True,
        data={
            "user_id": user_id,
            "full_name": user_record["full_name"],
            "phone": clean_phone,
            "role": requested_role,
            "created_at": now_iso
        },
        message="Đăng ký tài khoản thành công"
    )

@router.post("/login", response_model=GenericAuthResponse)
def login(payload: UserLoginRequest):
    user = USER_STORE.get(payload.phone) or SupabasePgStore.get_user_by_phone(payload.phone, strict=True)
    if user:
        user = USER_STORE.setdefault(payload.phone, user)
    if not user or not verify_password(payload.password, user["hashed_password"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Số điện thoại hoặc mật khẩu không chính xác"}
        )

    ensure_account_active(user["phone"], fresh=True)

    return GenericAuthResponse(
        success=True,
        data=_session_data(user),
        message="Đăng nhập thành công"
    )


@router.post("/refresh", response_model=GenericAuthResponse)
def refresh_session(authorization: Optional[str] = Header(None)):
    token = authorization[7:].strip() if authorization and authorization.startswith("Bearer ") else ""
    claims = decode_access_token(token) or {}
    phone = str(claims.get("phone") or "").strip()
    try:
        account = read_account(phone) if phone else None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "DATABASE_UNAVAILABLE", "message": "Hệ thống dữ liệu đang tạm bận. Thử lại sau ít phút."},
        )
    if not account:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "TOKEN_EXPIRED_OR_INVALID", "message": "Token không hợp lệ hoặc đã hết hạn"},
        )
    if "admin" in (claims.get("role"), account["role"]):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ADMIN_REFRESH_FORBIDDEN", "message": "Phiên quản trị không gia hạn được, vui lòng đăng nhập lại"},
        )
    refuse_locked(account)
    return GenericAuthResponse(
        success=True,
        data=_google_session_data(account) if phone.startswith("gg_") else _session_data(account),
        message="Đã gia hạn phiên đăng nhập",
    )

@router.get("/me", response_model=GenericAuthResponse)
def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "Yêu cầu Bearer token xác thực"}
        )

    token = authorization.split("Bearer ")[1].strip()
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "TOKEN_EXPIRED_OR_INVALID", "message": "Token không hợp lệ hoặc đã hết hạn"}
        )

    user = None
    for u in list(USER_STORE.values()):
        if u["user_id"] == payload.get("sub"):
            user = u
            break
    if not user and payload.get("phone"):
        user = SupabasePgStore.get_user_by_phone(str(payload["phone"]), strict=True)
        if user:
            user = USER_STORE.setdefault(user["phone"], user)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "USER_NOT_FOUND", "message": "Người dùng không tồn tại"}
        )

    ensure_account_active(user["phone"])

    return GenericAuthResponse(
        success=True,
        data={
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "phone": user["phone"],
            "email": user.get("email"),
            "role": user["role"],
            "created_at": user["created_at"]
        }
    )
