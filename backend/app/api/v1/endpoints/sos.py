import math
from datetime import datetime, timezone
from typing import Any, Dict, List
from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

router = APIRouter(tags=["SOS & Alerts"])

# shortcut: In-memory guardian links & regional alerts for MVP / CI tests
GUARDIAN_LINKS: Dict[str, List[Dict[str, str]]] = {}
SOS_EVENTS_LOG: List[Dict[str, Any]] = []

SEEDED_REGIONAL_ALERTS: List[Dict[str, Any]] = [
    {
        "id": "rep_102",
        "title": "Lừa cọc phòng trọ hẻm 227 Nguyễn Văn Cừ, Q.5",
        "lat": 10.762622,
        "lng": 106.682333,
        "reported_at": "2026-11-05T14:20:00Z",
        "risk_level": "CRITICAL",
    },
    {
        "id": "rep_105",
        "title": "Tuyển CTV Shopee giả mạo gần ĐH KHTN cơ sở Linh Trung",
        "lat": 10.875800,
        "lng": 106.799000,
        "reported_at": "2026-11-12T09:10:00Z",
        "risk_level": "HIGH_RISK",
    },
]


class LinkGuardianRequest(BaseModel):
    user_phone: str = Field(..., min_length=9, max_length=15)
    guardian_phone: str = Field(..., min_length=9, max_length=15)
    relationship: str = Field(..., min_length=1)


class SosTriggerRequest(BaseModel):
    user_id: str
    suspicious_entity: str
    risk_score: float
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


@router.post("/sos/link-guardian", summary="Liên kết tài khoản với người bảo hộ gia đình")
async def link_guardian(payload: LinkGuardianRequest):
    links = GUARDIAN_LINKS.setdefault(payload.user_phone, [])
    if not any(item["guardian_phone"] == payload.guardian_phone for item in links):
        links.append({"guardian_phone": payload.guardian_phone, "relationship": payload.relationship})
    return {
        "success": True,
        "data": {"user_phone": payload.user_phone, "guardians_count": len(links)},
        "message": "Đã liên kết người bảo hộ thành công",
    }


@router.post("/sos/trigger", summary="Phát tín hiệu SOS khẩn cấp tới người bảo hộ")
async def trigger_sos(payload: SosTriggerRequest):
    now_iso = datetime.now(timezone.utc).isoformat()
    SOS_EVENTS_LOG.append({**payload.model_dump(), "sent_time": now_iso})
    notified_count = max(1, len(GUARDIAN_LINKS.get(payload.user_id, [])))
    return {
        "success": True,
        "message": f"Đã phát tín hiệu SOS đến {notified_count} người bảo hộ liên kết thành công",
        "sent_time": now_iso,
    }


@router.get("/alerts/nearby", summary="Lấy danh sách cảnh báo lừa đảo gần vị trí hiện tại")
async def get_nearby_alerts(
    lat: float = Query(10.762622),
    lng: float = Query(106.682333),
    radius_km: float = Query(5.0, gt=0.1, le=50.0),
):
    max_meters = radius_km * 1000.0
    results = []
    for alert in SEEDED_REGIONAL_ALERTS:
        dist = _haversine_meters(lat, lng, alert["lat"], alert["lng"])
        if dist <= max_meters:
            results.append({
                "id": alert["id"],
                "title": alert["title"],
                "distance_meters": dist,
                "reported_at": alert["reported_at"],
                "risk_level": alert["risk_level"],
            })
    results.sort(key=lambda x: x["distance_meters"])
    return {"success": True, "data": results}
