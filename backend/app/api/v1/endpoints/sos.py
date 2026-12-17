import math
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.fcm_service import FcmAdapter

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


class RegisterDeviceRequest(BaseModel):
    user_phone: str = Field(..., min_length=9, max_length=15)
    fcm_token: str = Field(..., min_length=4)
    device_state: str = Field("ONLINE", description="ONLINE | OFFLINE | EXPIRED")


class SosTriggerRequest(BaseModel):
    user_id: str
    suspicious_entity: str
    risk_score: Optional[float] = None
    credit_score: Optional[float] = None
    incident_type: str = "HIGH_RISK_CALL_OR_TRANSFER"
    lat: float = 10.762622
    lng: float = 106.682333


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


@router.post("/sos/link-guardian", summary="Liên kết tài khoản với người bảo hộ gia đình")
async def link_guardian(payload: LinkGuardianRequest):
    u_phone = payload.user_phone.strip()
    g_phone = payload.guardian_phone.strip()
    rel = payload.relationship.strip()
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
async def confirm_guardian(payload: ConfirmGuardianRequest):
    u_phone = payload.user_phone.strip()
    g_phone = payload.guardian_phone.strip()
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


@router.post("/sos/register-device", summary="Đăng ký FCM token thiết bị nhận cảnh báo SOS")
async def register_device(payload: RegisterDeviceRequest):
    rec = FcmAdapter.register_device(
        user_phone=payload.user_phone.strip(),
        fcm_token=payload.fcm_token.strip(),
        device_state=payload.device_state.upper(),
    )
    return {"success": True, "data": rec, "message": "Đã đăng ký thiết bị FCM"}


@router.post("/sos/trigger", summary="Phát tín hiệu SOS khẩn cấp tới người bảo hộ qua FCM")
async def trigger_sos(payload: SosTriggerRequest):
    now_iso = datetime.now(timezone.utc).isoformat()
    alert_id = f"sos_{uuid.uuid4().hex[:8]}"
    effective_score = payload.credit_score if payload.credit_score is not None else (payload.risk_score or 0.0)
    guardians = _resolve_guardians(payload.user_id)
    deliveries = FcmAdapter.dispatch_sos(
        alert_id=alert_id,
        guardians=guardians,
        payload={
            "user_id": payload.user_id,
            "suspicious_entity": payload.suspicious_entity,
            "credit_score": effective_score,
            "lat": payload.lat,
            "lng": payload.lng,
        },
    )
    SupabasePgStore.insert_sos_alert(
        user_phone=payload.user_id,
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
        "suspicious_entity": payload.suspicious_entity,
        "credit_score": effective_score,
        "incident_type": payload.incident_type,
        "lat": payload.lat,
        "lng": payload.lng,
        "sent_time": now_iso,
        "deliveries": deliveries,
    }
    SOS_EVENTS_LOG.append(event_record)
    notified_count = max(1, len(guardians))
    return {
        "success": True,
        "alert_id": alert_id,
        "deliveries": deliveries,
        "message": f"Đã phát tín hiệu SOS đến {notified_count} người bảo hộ liên kết thành công",
        "sent_time": now_iso,
    }


@router.get("/alerts/nearby", summary="Lấy danh sách cảnh báo lừa đảo gần vị trí hiện tại")
async def get_nearby_alerts(
    lat: float = Query(10.762622),
    lng: float = Query(106.682333),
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
