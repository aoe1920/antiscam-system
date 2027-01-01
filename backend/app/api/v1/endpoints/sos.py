import asyncio
import logging
import math
import os
import re
import threading
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field

from backend.app.core.account_status import USER_STORE, admin_role_revoked, ensure_account_active
from backend.app.core.area import hide_contacts, public_point
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import AsyncTaskQueue, PgConnectionPool
from backend.app.core.security import decode_access_token
from backend.app.services.family_service import family_service
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.web_push_service import WebPushService

router = APIRouter(tags=["SOS & Alerts"])

GUARDIAN_LINKS: Dict[str, List[Dict[str, Any]]] = {}
SOS_EVENTS_LOG: List[Dict[str, Any]] = []

REGIONAL_ALERTS: List[Dict[str, Any]] = []

SOS_COOLDOWN_SEC = 10.0
SOS_LOOKUP_WAIT_SEC = 3.0
SOS_LOOKUP_GIVE_UP_SEC = 10.0
# SOS has its own threads so that requests stuck on the database cannot hold it back.
logger = logging.getLogger(__name__)
_SOS_WORKERS = ThreadPoolExecutor(max_workers=32, thread_name_prefix="sg-sos")
_SOS_LOOKUPS = ThreadPoolExecutor(max_workers=32, thread_name_prefix="sg-sos-lookup")
_SOS_CHANNELS = ThreadPoolExecutor(max_workers=16, thread_name_prefix="sg-sos-ch")

# Sent by the app and the website on their own when a result is dangerous.
AUTO_SOS_INCIDENT_TYPES = (
    "HIGH_RISK_CALL_OR_TRANSFER",
    "MESSAGE_LINK_OR_TRANSFER",
    "HIGH_RISK_CONTENT",
    "HIGH_RISK_CALL",
    "RISKY_BANK_TRANSFER",
    "RISKY_QR_TRANSFER",
)


class LinkGuardianRequest(BaseModel):
    user_phone: str = Field(..., min_length=9, max_length=15)
    guardian_phone: str = Field(..., min_length=9, max_length=15)
    relationship: str = Field(..., min_length=1)


class ConfirmGuardianRequest(BaseModel):
    user_phone: str = Field(..., min_length=9, max_length=15)
    guardian_phone: str = Field(..., min_length=9, max_length=15)


class UnlinkGuardianRequest(BaseModel):
    user_phone: str = Field(..., min_length=9, max_length=15)
    guardian_phone: str = Field(..., min_length=9, max_length=15)


class RegisterDeviceRequest(BaseModel):
    user_phone: str = Field(..., min_length=9, max_length=15)
    fcm_token: str = Field(..., min_length=4, max_length=4096)
    device_state: str = Field("ONLINE", description="ONLINE | OFFLINE | EXPIRED")
    device_id: Optional[str] = Field(None, pattern=r"^[A-Za-z0-9_\-]{8,64}$", description="Mã cài đặt do app tự sinh")
    capabilities: List[str] = Field(default_factory=list, description="Loại thông báo app xử lý được, ví dụ FAMILY_INVITE")


class UnregisterDeviceRequest(BaseModel):
    user_phone: str = Field(..., min_length=9, max_length=15)
    fcm_token: str = Field(..., min_length=4, max_length=4096)


class SosTriggerRequest(BaseModel):
    user_id: str = Field(..., min_length=3, max_length=64)
    suspicious_entity: str = Field(..., min_length=1, max_length=255)
    risk_score: Optional[float] = None
    credit_score: Optional[float] = None
    incident_type: str = Field("HIGH_RISK_CALL_OR_TRANSFER", max_length=80)
    lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    lng: Optional[float] = Field(None, ge=-180.0, le=180.0)


_RECENT_SOS_COOLDOWN: Dict[str, float] = {}
_SOS_COOLDOWN_LOCK = threading.Lock()


def _claim_sos(key: str) -> bool:
    with _SOS_COOLDOWN_LOCK:
        now = time.monotonic()
        if now - _RECENT_SOS_COOLDOWN.get(key, float("-inf")) < SOS_COOLDOWN_SEC:
            return False
        if len(_RECENT_SOS_COOLDOWN) >= 1024:
            for old in [k for k, sent_at in _RECENT_SOS_COOLDOWN.items() if now - sent_at >= SOS_COOLDOWN_SEC]:
                del _RECENT_SOS_COOLDOWN[old]
        _RECENT_SOS_COOLDOWN[key] = now
        return True


def _normalize_vn_phone(raw: str) -> str:
    cleaned = re.sub(r"[\s.\-()]", "", (raw or "").strip())
    if cleaned.startswith("+84"):
        cleaned = "0" + cleaned[3:]
    elif cleaned.startswith("84") and len(cleaned) in (11, 12):
        cleaned = "0" + cleaned[2:]
    if not re.fullmatch(r"0\d{8,10}", cleaned):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_PHONE_NUMBER", "message": "Số điện thoại không đúng định dạng Việt Nam"},
        )
    return cleaned


def _decode_sos_caller(authorization: Optional[str], require_auth: bool = False) -> Optional[Dict[str, Any]]:
    if not authorization:
        if require_auth or settings.SOS_REQUIRE_AUTH:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "SOS_AUTH_REQUIRED", "message": "Yêu cầu xác thực Bearer token cho thao tác SOS"},
            )
        return None
    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_AUTH_HEADER", "message": "Định dạng Bearer token không hợp lệ"},
        )
    claims = decode_access_token(authorization.split("Bearer ", 1)[1].strip())
    if not claims:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "TOKEN_EXPIRED_OR_INVALID", "message": "Token xác thực không hợp lệ hoặc đã hết hạn"},
        )
    return claims


def _require_sos_caller(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    return _decode_sos_caller(authorization, require_auth=True)


def _verify_sos_caller_identity(
    expected_phones: List[str],
    authorization: Optional[str],
    claims: Optional[Dict[str, Any]] = None,
    allow_locked: bool = False,
) -> bool:
    resolved = claims if claims is not None else _decode_sos_caller(authorization)
    if resolved is None:
        return False
    caller_phone = str(resolved.get("phone") or "").strip()
    if not allow_locked:
        ensure_account_active(caller_phone)
    if caller_phone in expected_phones:
        return True
    if resolved.get("role") != "admin" or admin_role_revoked(caller_phone):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "SOS_IDENTITY_MISMATCH",
                "message": "Không được phép thao tác liên kết hoặc thiết bị SOS của số điện thoại khác",
            },
        )
    return True


def require_own_phone(phone: str, claims: Dict[str, Any]) -> None:
    """For private data: not even an administrator acts for someone else."""
    if str(claims.get("phone") or "").strip() != phone:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "SOS_IDENTITY_MISMATCH", "message": "Chỉ thao tác được trên tài khoản của chính mình"},
        )


def _mask_deliveries(deliveries: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    masked: Dict[str, str] = {}
    for phone in dict.fromkeys(d["guardian_phone"] for d in deliveries):
        short = f"{phone[:3]}****{phone[-3:]}"
        same = sum(1 for m in masked.values() if m.split("#")[0] == short)
        masked[phone] = f"{short}#{same + 1}" if same else short
    return [{**d, "guardian_phone": masked[d["guardian_phone"]]} for d in deliveries]


def _haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return int(round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))))


def _resolve_guardians(user_phone: str) -> List[Dict[str, Any]]:
    phone = user_phone.strip()
    pg_links = SupabasePgStore.list_family_guardians(phone)
    if pg_links:
        GUARDIAN_LINKS[phone] = [dict(item) for item in pg_links]
    return list(GUARDIAN_LINKS.get(phone, []))


def _sos_targets(phone: str, database_sec: float) -> Dict[str, Any]:
    with PgConnectionPool.give_up_after(database_sec):
        guardians = _resolve_guardians(phone)
        family_phones, family_name = family_service.sos_contacts(phone)
        linked = {g["guardian_phone"] for g in guardians if g.get("is_confirmed")}
        extra = [{"guardian_phone": p, "is_confirmed": True, "can_receive_sos": True} for p in family_phones if p not in linked]
        reachable = [g["guardian_phone"] for g in guardians if g.get("is_confirmed") and g.get("can_receive_sos", True)]
        phones = list(dict.fromkeys(reachable + family_phones))
        return {
            "sender_name": family_name or _registered_name(phone),
            "guardians": guardians + extra,
            "phones": phones,
            "devices": {p: FcmAdapter.get_registered_devices(p) for p in phones},
            "subscriptions": {p: WebPushService.subscriptions(p) for p in phones},
        }


def _await_sos_targets(phone: str, lookup: "Future[Dict[str, Any]]") -> Tuple[Dict[str, Any], bool]:
    known = _sos_targets(phone, 0) if PgConnectionPool.recently_failed() else {}
    someone_known = any([*known.get("devices", {}).values(), *known.get("subscriptions", {}).values()])
    try:
        return lookup.result(timeout=0 if someone_known else SOS_LOOKUP_WAIT_SEC), True
    except Exception:
        if not someone_known:
            PgConnectionPool.note_failure()
        return known or _sos_targets(phone, 0), False


def _not_yet_alerted(found: Dict[str, Any], alerted: Dict[str, Any]) -> Dict[str, Any]:
    tokens = {d.get("fcm_token") for devices in alerted["devices"].values() for d in devices}
    endpoints = {s["endpoint"] for subs in alerted["subscriptions"].values() for s in subs}
    devices = {p: [d for d in found["devices"][p] if d.get("fcm_token") not in tokens] for p in found["phones"]}
    return {
        **found,
        "guardians": [
            g
            for g in found["guardians"]
            if devices.get(g["guardian_phone"]) or g["guardian_phone"] not in alerted["phones"]
        ],
        "devices": devices,
        "subscriptions": {
            p: [s for s in found["subscriptions"][p] if s["endpoint"] not in endpoints] for p in found["phones"]
        },
    }


def _send_sos(alert: Dict[str, Any], targets: Dict[str, Any]) -> List[Dict[str, Any]]:
    started = time.perf_counter()
    uid, entity, sender_name = alert["user_phone"], alert["suspicious_entity"], targets["sender_name"]
    fcm_future = _SOS_CHANNELS.submit(
        FcmAdapter.dispatch_sos,
        alert_id=alert["alert_id"],
        guardians=targets["guardians"],
        payload={
            "user_id": uid,
            "sender_name": sender_name,
            "suspicious_entity": entity,
            "credit_score": alert["credit_score"],
            "lat": alert["lat"],
            "lng": alert["lng"],
        },
        known_devices=targets["devices"],
    )
    web_future = _SOS_CHANNELS.submit(
        WebPushService.send,
        targets["phones"],
        {
            "type": "SOS",
            "alert_id": alert["alert_id"],
            "title": "Người thân cần bạn hỗ trợ",
            "body": f"{sender_name or uid} vừa gặp đối tượng nguy hiểm: {entity}. Hãy gọi hỏi thăm ngay.",
            "url": "/family",
            "user_phone": uid,
            "suspicious_entity": entity,
            "credit_score": alert["credit_score"],
        },
        known_subscriptions=targets["subscriptions"],
    )
    deliveries = fcm_future.result() + web_future.result()
    sos_dispatch_ms = (time.perf_counter() - started) * 1000.0
    logger.info(
        "sos_dispatch alert_id=%s delivery_count=%d sent_count=%d sos_dispatch_ms=%.2f",
        alert["alert_id"],
        len(deliveries),
        sum(1 for d in deliveries if d.get("delivery_status") == "SENT"),
        sos_dispatch_ms,
    )
    return deliveries


def _save_sos(alert: Dict[str, Any]) -> None:
    SupabasePgStore.insert_sos_alert(
        user_phone=alert["user_phone"],
        suspicious_entity=alert["suspicious_entity"],
        risk_score=alert["credit_score"],
        incident_type=alert["incident_type"],
        lat=alert["lat"],
        lng=alert["lng"],
        deliveries=alert["deliveries"],
    )


def _finish_sos(alert: Dict[str, Any], alerted: Dict[str, Any], lookup: "Future[Dict[str, Any]]") -> None:
    try:
        alert["deliveries"] = alert["deliveries"] + _send_sos(alert, _not_yet_alerted(lookup.result(), alerted))
    finally:
        _save_sos(alert)


@router.post("/sos/link-guardian", summary="Liên kết tài khoản với người bảo hộ gia đình")
def link_guardian(payload: LinkGuardianRequest, authorization: Optional[str] = Header(None)):
    u_phone = _normalize_vn_phone(payload.user_phone)
    g_phone = _normalize_vn_phone(payload.guardian_phone)
    _verify_sos_caller_identity([u_phone], authorization)
    rel = payload.relationship.strip()[:60]
    if u_phone == g_phone:
        raise HTTPException(
            status_code=400,
            detail={"code": "SELF_GUARDIAN_NOT_ALLOWED", "message": "Không thể tự liên kết bảo hộ với chính mình"},
        )

    existing = _resolve_guardians(u_phone)
    if any(item["guardian_phone"] == g_phone for item in existing):
        raise HTTPException(
            status_code=400,
            detail={"code": "DUPLICATE_GUARDIAN_LINK", "message": "Cặp liên kết bảo hộ này đã tồn tại"},
        )

    pg_inserted = SupabasePgStore.insert_family_guardian(u_phone, g_phone, rel)
    if pg_inserted is False:
        raise HTTPException(
            status_code=400,
            detail={"code": "DUPLICATE_GUARDIAN_LINK", "message": "Cặp liên kết bảo hộ này đã tồn tại"},
        )

    link_entry = {
        "guardian_phone": g_phone,
        "relationship": rel,
        "is_confirmed": False,
        "can_receive_sos": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    links = GUARDIAN_LINKS.setdefault(u_phone, list(existing))
    if not any(item["guardian_phone"] == g_phone for item in links):
        links.append(link_entry)
    return {
        "success": True,
        "data": {
            "user_phone": u_phone,
            "guardian_phone": g_phone,
            "is_confirmed": False,
            "guardians_count": len(links),
        },
        "message": "Đã gửi yêu cầu liên kết người bảo hộ thành công",
    }


@router.post("/sos/confirm-guardian", summary="Người bảo hộ xác nhận chấp nhận liên kết hai chiều")
def confirm_guardian(payload: ConfirmGuardianRequest, authorization: Optional[str] = Header(None)):
    u_phone = _normalize_vn_phone(payload.user_phone)
    g_phone = _normalize_vn_phone(payload.guardian_phone)
    _verify_sos_caller_identity([g_phone], authorization)
    pg_updated = SupabasePgStore.confirm_family_guardian(u_phone, g_phone)
    missing = pg_updated is None and SupabasePgStore.is_enabled()
    links = [] if missing else GUARDIAN_LINKS.get(u_phone, [])
    for item in links:
        if item["guardian_phone"] == g_phone:
            item["is_confirmed"] = True
            return {
                "success": True,
                "data": item,
                "message": "Đã xác nhận liên kết bảo hộ gia đình hai chiều",
            }
    if pg_updated is not None:
        refreshed = _resolve_guardians(u_phone)
        matched = next((i for i in refreshed if i["guardian_phone"] == g_phone), dict(pg_updated))
        return {
            "success": True,
            "data": matched,
            "message": "Đã xác nhận liên kết bảo hộ gia đình hai chiều",
        }
    raise HTTPException(
        status_code=404,
        detail={"code": "GUARDIAN_LINK_NOT_FOUND", "message": "Không tìm thấy yêu cầu liên kết bảo hộ"},
    )


def _registered_name(phone: str) -> Optional[str]:
    return (USER_STORE.get(phone) or {}).get("full_name")


def _public_link(item: Dict[str, Any], phone: str, full_name: Optional[str] = None) -> Dict[str, Any]:
    return {
        "phone": phone,
        "full_name": full_name,
        "relationship": item.get("relationship", ""),
        "is_confirmed": bool(item.get("is_confirmed")),
        "can_receive_sos": bool(item.get("can_receive_sos", True)),
        "created_at": item.get("created_at"),
    }


@router.get("/sos/guardians", summary="Danh sách người bảo hộ và người được bảo hộ của một số điện thoại")
def list_family_links(
    phone: str = Query(..., min_length=9, max_length=15),
    claims: Dict[str, Any] = Depends(_require_sos_caller),
):
    me = _normalize_vn_phone(phone)
    _verify_sos_caller_identity([me], None, claims=claims)
    pg_links = SupabasePgStore.list_family_links(me)
    if pg_links is not None:
        if pg_links["guardians"]:
            GUARDIAN_LINKS[me] = [
                {"guardian_phone" if k == "phone" else k: v for k, v in i.items() if k != "full_name"}
                for i in pg_links["guardians"]
            ]
        guardians = [_public_link(i, i["phone"], i.get("full_name")) for i in pg_links["guardians"]]
        wards = [_public_link(i, i["phone"], i.get("full_name")) for i in pg_links["wards"]]
    else:
        guardians = [_public_link(i, i["guardian_phone"], _registered_name(i["guardian_phone"])) for i in GUARDIAN_LINKS.get(me, [])]
        wards = [
            _public_link(i, ward_phone, _registered_name(ward_phone))
            for ward_phone, items in list(GUARDIAN_LINKS.items())
            for i in items
            if i["guardian_phone"] == me
        ]
    return {
        "success": True,
        "data": {"phone": me, "guardians": guardians, "wards": wards},
        "message": "Lấy danh sách liên kết gia đình thành công",
    }


@router.post("/sos/unlink-guardian", summary="Hủy liên kết bảo hộ, gọi được từ cả hai phía")
def unlink_guardian(payload: UnlinkGuardianRequest, authorization: Optional[str] = Header(None)):
    u_phone = _normalize_vn_phone(payload.user_phone)
    g_phone = _normalize_vn_phone(payload.guardian_phone)
    _verify_sos_caller_identity([u_phone, g_phone], authorization)
    pg_deleted = SupabasePgStore.delete_family_guardian(u_phone, g_phone)
    links = GUARDIAN_LINKS.get(u_phone, [])
    kept = [i for i in links if i["guardian_phone"] != g_phone]
    removed_local = len(kept) != len(links)
    if u_phone in GUARDIAN_LINKS:
        GUARDIAN_LINKS[u_phone] = kept
    if not removed_local and not pg_deleted:
        raise HTTPException(
            status_code=404,
            detail={"code": "GUARDIAN_LINK_NOT_FOUND", "message": "Không tìm thấy liên kết bảo hộ"},
        )
    return {
        "success": True,
        "data": {"user_phone": u_phone, "guardian_phone": g_phone, "removed": True},
        "message": "Đã hủy liên kết bảo hộ",
    }


@router.post("/sos/register-device", summary="Đăng ký FCM token thiết bị nhận cảnh báo SOS")
def register_device(payload: RegisterDeviceRequest, authorization: Optional[str] = Header(None)):
    u_phone = _normalize_vn_phone(payload.user_phone)
    _verify_sos_caller_identity([u_phone], authorization, allow_locked=True)
    clean_token = payload.fcm_token.strip()
    if any(ord(ch) < 32 or ch.isspace() for ch in clean_token):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_FCM_TOKEN", "message": "FCM token chứa ký tự điều khiển không hợp lệ"},
        )
    state_upper = payload.device_state.strip().upper()
    if state_upper not in ("ONLINE", "OFFLINE", "EXPIRED"):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_DEVICE_STATE", "message": "Trạng thái thiết bị chỉ nhận ONLINE, OFFLINE hoặc EXPIRED"},
        )
    rec = FcmAdapter.register_device(
        user_phone=u_phone,
        fcm_token=clean_token,
        device_state=state_upper,
        device_id=payload.device_id,
        capabilities=payload.capabilities,
    )
    return {"success": True, "data": rec, "message": "Đã đăng ký thiết bị FCM"}


@router.post("/sos/unregister-device", summary="Đăng xuất: máy này thôi nhận SOS của tài khoản")
def unregister_device(payload: UnregisterDeviceRequest, claims: Dict[str, Any] = Depends(_require_sos_caller)):
    u_phone = _normalize_vn_phone(payload.user_phone)
    require_own_phone(u_phone, claims)
    removed = FcmAdapter.unregister_device(u_phone, payload.fcm_token)
    return {
        "success": True,
        "data": {"user_phone": u_phone, "removed": removed},
        "message": "Máy này không còn nhận SOS của tài khoản",
    }


@router.post("/sos/trigger", summary="Phát tín hiệu SOS khẩn cấp tới người bảo hộ qua FCM")
async def trigger_sos(payload: SosTriggerRequest, authorization: Optional[str] = Header(None)):
    return await asyncio.get_running_loop().run_in_executor(_SOS_WORKERS, _trigger_sos, payload, authorization)


def _trigger_sos(payload: SosTriggerRequest, authorization: Optional[str]) -> Dict[str, Any]:
    clean_uid = payload.user_id.strip()
    if re.fullmatch(r"(?:\+?84|0)[\d\s.\-()]{8,13}", clean_uid):
        clean_uid = _normalize_vn_phone(clean_uid)
    is_authenticated = _verify_sos_caller_identity([clean_uid], authorization, allow_locked=True)
    if payload.incident_type.strip().upper() not in AUTO_SOS_INCIDENT_TYPES:
        ensure_account_active(
            clean_uid,
            message="Tài khoản đang bị khóa nên không gửi được SOS. Hãy gọi thẳng cho người thân.",
            quick=True,
        )

    if not os.getenv("PYTEST_CURRENT_TEST") and not _claim_sos(f"{clean_uid}:{payload.suspicious_entity.strip()}"):
        raise HTTPException(
            status_code=429,
            detail={"code": "SOS_COOLDOWN_ACTIVE", "message": "Tín hiệu SOS vừa được phát đi, vui lòng đợi 10 giây"},
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    alert_id = f"sos_{uuid.uuid4().hex[:8]}"
    effective_score = payload.credit_score if payload.credit_score is not None else (payload.risk_score or 0.0)
    alert = {
        "alert_id": alert_id,
        "user_id": payload.user_id,
        "user_phone": clean_uid,
        "suspicious_entity": payload.suspicious_entity,
        "credit_score": effective_score,
        "incident_type": payload.incident_type,
        "lat": payload.lat,
        "lng": payload.lng,
        "sent_time": now_iso,
    }
    lookup = _SOS_LOOKUPS.submit(_sos_targets, clean_uid, SOS_LOOKUP_GIVE_UP_SEC)
    targets, complete = _await_sos_targets(clean_uid, lookup)
    deliveries = alert["deliveries"] = _send_sos(alert, targets)
    SOS_EVENTS_LOG.append(alert)
    if complete:
        AsyncTaskQueue.fire_and_forget(_save_sos, alert)
    else:
        _SOS_LOOKUPS.submit(_finish_sos, alert, targets, lookup)
    notified_count = sum(1 for d in deliveries if d.get("delivery_status") == "SENT")
    response_deliveries = deliveries if is_authenticated else _mask_deliveries(deliveries)
    return {
        "success": True,
        "alert_id": alert_id,
        "deliveries": response_deliveries,
        "message": f"Đã gửi thành công cảnh báo SOS đến {notified_count}/{len(deliveries)} thiết bị người bảo hộ",
        "sent_time": now_iso,
    }


@router.get("/alerts/nearby", summary="Lấy danh sách cảnh báo lừa đảo gần vị trí hiện tại")
def get_nearby_alerts(
    lat: Optional[float] = Query(None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(None, ge=-180.0, le=180.0),
    radius_km: float = Query(3.0, gt=0.1, le=50.0),
):
    """Without a position, every recent alert comes back and the client measures the distance itself."""
    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=400,
            detail={"code": "INCOMPLETE_LOCATION", "message": "Vị trí phải có đủ vĩ độ và kinh độ"},
        )
    max_meters = radius_km * 1000.0
    pg_alerts = SupabasePgStore.list_area_alerts(limit=200)
    source_alerts = pg_alerts if pg_alerts else list(REGIONAL_ALERTS)
    results = []
    for alert in source_alerts:
        alert_lat, alert_lng = public_point(alert["lat"], alert["lng"])
        dist = None if lat is None else _haversine_meters(lat, lng, alert_lat, alert_lng)
        if dist is None or dist <= max_meters:
            results.append(
                {
                    "id": alert["id"],
                    "title": hide_contacts(alert["title"]),
                    "lat": alert_lat,
                    "lng": alert_lng,
                    "distance_meters": dist,
                    "reported_at": alert["reported_at"],
                    "risk_level": alert["risk_level"],
                }
            )
    if lat is not None:
        results.sort(key=lambda x: x["distance_meters"])
    return {"success": True, "data": results}
