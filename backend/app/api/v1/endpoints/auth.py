import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Header, status
from backend.app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    GenericAuthResponse
)
from backend.app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token
)
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore

router = APIRouter()

USER_STORE: Dict[str, Dict[str, Any]] = {}

@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=GenericAuthResponse)
async def register(payload: UserRegisterRequest):
    requested_role = (payload.role or "user").strip().lower()
    if requested_role not in ("user", "guardian"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ROLE_ESCALATION_FORBIDDEN", "message": "Không được phép tự đăng ký quyền quản trị viên"},
        )

    clean_phone = payload.phone.strip()
    existing_ram = USER_STORE.get(clean_phone)
    existing_pg = SupabasePgStore.get_user_by_phone(clean_phone)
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

    user_id = (existing_pg or {}).get("user_id") or str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    user_record = {
        "user_id": user_id,
        "full_name": payload.full_name.strip(),
        "phone": clean_phone,
        "email": payload.email,
        "hashed_password": hash_password(payload.password),
        "role": requested_role,
        "status": "active",
        "suspended_until": None,
        "created_at": now_iso
    }
    USER_STORE[clean_phone] = user_record
    SupabasePgStore.upsert_user(user_record)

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
async def login(payload: UserLoginRequest):
    user = USER_STORE.get(payload.phone) or SupabasePgStore.get_user_by_phone(payload.phone)
    if user and payload.phone not in USER_STORE:
        USER_STORE[payload.phone] = user
    if not user or not verify_password(payload.password, user["hashed_password"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Số điện thoại hoặc mật khẩu không chính xác"}
        )

    if user.get("status") in ("suspended", "banned"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": f"ACCOUNT_{user['status'].upper()}",
                "message": "Tài khoản đang bị tạm khóa hoặc cấm truy cập do vi phạm quy định",
            },
        )

    token = create_access_token(
        data={"sub": user["user_id"], "phone": user["phone"], "role": user["role"]},
        expires_delta=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )

    return GenericAuthResponse(
        success=True,
        data={
            "access_token": token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            "user": {
                "user_id": user["user_id"],
                "full_name": user["full_name"],
                "phone": user["phone"],
                "role": user["role"]
            }
        },
        message="Đăng nhập thành công"
    )

@router.get("/me", response_model=GenericAuthResponse)
async def get_current_user(authorization: Optional[str] = Header(None)):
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
    for u in USER_STORE.values():
        if u["user_id"] == payload.get("sub"):
            user = u
            break
    if not user and payload.get("phone"):
        user = SupabasePgStore.get_user_by_phone(str(payload["phone"]))
        if user:
            USER_STORE[user["phone"]] = user

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "USER_NOT_FOUND", "message": "Người dùng không tồn tại"}
        )

    if user.get("status") in ("suspended", "banned"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": f"ACCOUNT_{user['status'].upper()}",
                "message": "Tài khoản đã bị khóa quyền truy cập",
            },
        )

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
