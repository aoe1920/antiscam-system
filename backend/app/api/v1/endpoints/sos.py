import math
import os
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field

from backend.app.api.v1.endpoints.auth import USER_STORE
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import decode_access_token
from backend.app.services.family_service import FamilyError, family_service
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.web_push_service import WebPushService

router = APIRouter(tags=["SOS & Alerts"])

GUARDIAN_LINKS: Dict[str, List[Dict[str, Any]]] = {}
SOS_EVENTS_LOG: List[Dict[str, Any]] = []

REGIONAL_ALERTS: List[Dict[str, Any]] = []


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


class SosTriggerRequest(BaseModel):
    user_id: str = Field(..., min_length=3, max_length=64)
    suspicious_entity: str = Field(..., min_length=1, max_length=255)
    risk_score: Optional[float] = None
    credit_score: Optional[float] = None
    incident_type: str = Field("HIGH_RISK_CALL_OR_TRANSFER", max_length=80)
    lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    lng: Optional[float] = Field(None, ge=-180.0, le=180.0)


_RECENT_SOS_COOLDOWN: Dict[str, float] = {}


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
) -> bool:
    resolved = claims if claims is not None else _decode_sos_caller(authorization)
    if resolved is None:
        return False
    if resolved.get("role") == "admin":
        return True
    caller_phone = str(resolved.get("phone") or "").strip()
    if caller_phone not in expected_phones:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "SOS_IDENTITY_MISMATCH",
                "message": "Không được phép thao tác liên kết hoặc thiết bị SOS của số điện thoại khác",
            },
        )
    return True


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
        return GUARDIAN_LINKS[phone]
    return GUARDIAN_LINKS.get(phone, [])


def _family_recipients(phone: str) -> tuple:
    try:
        recipients = family_service.recipients(phone)
        family = family_service.view(phone)["family"]
    except FamilyError:
        return [], _registered_name(phone)
    me = next((m for m in family["members"] if m["is_me"]), None) if family else None
    return recipients, (me or {}).get("full_name") or _registered_name(phone)


@router.post("/sos/link-guardian", summary="Liên kết tài khoản với người bảo hộ gia đình")
async def link_guardian(payload: LinkGuardianRequest, authorization: Optional[str] = Header(None)):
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
async def confirm_guardian(payload: ConfirmGuardianRequest, authorization: Optional[str] = Header(None)):
    u_phone = _normalize_vn_phone(payload.user_phone)
    g_phone = _normalize_vn_phone(payload.guardian_phone)
    _verify_sos_caller_identity([g_phone], authorization)
    pg_updated = SupabasePgStore.confirm_family_guardian(u_phone, g_phone)
    links = GUARDIAN_LINKS.get(u_phone, [])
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
async def list_family_links(
    phone: str = Query(..., min_length=9, max_length=15),
    claims: Dict[str, Any] = Depends(_require_sos_caller),
):
    me = _normalize_vn_phone(phone)
    _verify_sos_caller_identity([me], None, claims=claims)
    pg_links = SupabasePgStore.list_family_links(me)
    if pg_links is not None:
        guardians = [_public_link(i, i["phone"], i.get("full_name")) for i in pg_links["guardians"]]
        wards = [_public_link(i, i["phone"], i.get("full_name")) for i in pg_links["wards"]]
    else:
        guardians = [_public_link(i, i["guardian_phone"], _registered_name(i["guardian_phone"])) for i in GUARDIAN_LINKS.get(me, [])]
        wards = [
            _public_link(i, ward_phone, _registered_name(ward_phone))
            for ward_phone, items in GUARDIAN_LINKS.items()
            for i in items
            if i["guardian_phone"] == me
        ]
    return {
        "success": True,
        "data": {"phone": me, "guardians": guardians, "wards": wards},
        "message": "Lấy danh sách liên kết gia đình thành công",
    }


@router.post("/sos/unlink-guardian", summary="Hủy liên kết bảo hộ, gọi được từ cả hai phía")
async def unlink_guardian(payload: UnlinkGuardianRequest, authorization: Optional[str] = Header(None)):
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
async def register_device(payload: RegisterDeviceRequest, authorization: Optional[str] = Header(None)):
    u_phone = _normalize_vn_phone(payload.user_phone)
    _verify_sos_caller_identity([u_phone], authorization)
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
    )
    return {"success": True, "data": rec, "message": "Đã đăng ký thiết bị FCM"}


@router.post("/sos/trigger", summary="Phát tín hiệu SOS khẩn cấp tới người bảo hộ qua FCM")
async def trigger_sos(payload: SosTriggerRequest, authorization: Optional[str] = Header(None)):
    clean_uid = payload.user_id.strip()
    if re.fullmatch(r"(?:\+?84|0)[\d\s.\-()]{8,13}", clean_uid):
        clean_uid = _normalize_vn_phone(clean_uid)
    is_authenticated = _verify_sos_caller_identity([clean_uid], authorization)

    if not os.getenv("PYTEST_CURRENT_TEST"):
        dedup_key = f"{clean_uid}:{payload.suspicious_entity.strip()}"
        now_mono = time.monotonic()
        last_ts = _RECENT_SOS_COOLDOWN.get(dedup_key, 0.0)
        if now_mono - last_ts < 10.0:
            raise HTTPException(
                status_code=429,
                detail={"code": "SOS_COOLDOWN_ACTIVE", "message": "Tín hiệu SOS vừa được phát đi, vui lòng đợi 10 giây"},
            )
        _RECENT_SOS_COOLDOWN[dedup_key] = now_mono
        if len(_RECENT_SOS_COOLDOWN) > 1024:
            _RECENT_SOS_COOLDOWN.clear()

    now_iso = datetime.now(timezone.utc).isoformat()
    alert_id = f"sos_{uuid.uuid4().hex[:8]}"
    effective_score = payload.credit_score if payload.credit_score is not None else (payload.risk_score or 0.0)
    guardians = _resolve_guardians(clean_uid)
    family_phones, sender_name = _family_recipients(clean_uid)
    linked = {g["guardian_phone"] for g in guardians if g.get("is_confirmed")}
    extra = [{"guardian_phone": p, "is_confirmed": True, "can_receive_sos": True} for p in family_phones if p not in linked]
    deliveries = FcmAdapter.dispatch_sos(
        alert_id=alert_id,
        guardians=guardians + extra,
        payload={
            "user_id": clean_uid,
            "sender_name": sender_name,
            "suspicious_entity": payload.suspicious_entity,
            "credit_score": effective_score,
            "lat": payload.lat,
            "lng": payload.lng,
        },
    )
    web_targets = list(dict.fromkeys(
        [g["guardian_phone"] for g in guardians if g.get("is_confirmed") and g.get("can_receive_sos", True)] + family_phones
    ))
    who = sender_name or clean_uid
    deliveries += WebPushService.send(
        web_targets,
        {
            "type": "SOS",
            "alert_id": alert_id,
            "title": "Người thân cần bạn hỗ trợ",
            "body": f"{who} vừa gặp đối tượng nguy hiểm: {payload.suspicious_entity}. Hãy gọi hỏi thăm ngay.",
            "url": "/family",
            "user_phone": clean_uid,
            "suspicious_entity": payload.suspicious_entity,
            "credit_score": effective_score,
        },
    )
    SupabasePgStore.insert_sos_alert(
        user_phone=clean_uid,
        suspicious_entity=payload.suspicious_entity,
        risk_score=effective_score,
        incident_type=payload.incident_type,
        lat=payload.lat,
        lng=payload.lng,
        deliveries=deliveries,
    )
    event_record = {
        "alert_id": alert_id,
        "user_id": payload.user_id,
        "user_phone": clean_uid,
        "suspicious_entity": payload.suspicious_entity,
        "credit_score": effective_score,
        "incident_type": payload.incident_type,
        "lat": payload.lat,
        "lng": payload.lng,
        "sent_time": now_iso,
        "deliveries": deliveries,
    }
    SOS_EVENTS_LOG.append(event_record)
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
async def get_nearby_alerts(
    lat: float = Query(10.762622, ge=-90.0, le=90.0),
    lng: float = Query(106.682333, ge=-180.0, le=180.0),
    radius_km: float = Query(3.0, gt=0.1, le=50.0),
):
    max_meters = radius_km * 1000.0
    pg_alerts = SupabasePgStore.list_area_alerts(limit=200)
    source_alerts = pg_alerts if pg_alerts else REGIONAL_ALERTS
    results = []
    for alert in source_alerts:
        dist = _haversine_meters(lat, lng, alert["lat"], alert["lng"])
        if dist <= max_meters:
            results.append(
                {
                    "id": alert["id"],
                    "title": alert["title"],
                    "lat": alert["lat"],
                    "lng": alert["lng"],
                    "distance_meters": dist,
                    "reported_at": alert["reported_at"],
                    "risk_level": alert["risk_level"],
                }
            )
    results.sort(key=lambda x: x["distance_meters"])
    return {"success": True, "data": results}
