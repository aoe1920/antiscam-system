import math
import re
from typing import Any, Dict, Optional, Tuple

from fastapi import HTTPException

Point = Tuple[float, float]

ALERT_RADIUS_M = 3000
# Two decimals is a cell of about 1 km, so a public alert names an area and never one house.
PUBLIC_DECIMALS = 2

INCIDENT_LABELS = {
    "DEPOSIT_SCAM": "Lừa đặt cọc",
    "TASK_SCAM": "Việc nhẹ lương cao",
    "AUTHORITY_IMPERSONATION": "Mạo danh cơ quan nhà nước",
    "PHISHING": "Đường dẫn giả mạo",
}

# (lat, lng) outline of mainland Viet Nam and its coastal islands, drawn about 10 km outside the border.
_MAINLAND: Tuple[Point, ...] = (
    (22.35, 101.98), (22.60, 102.15), (22.88, 102.45), (22.75, 102.95), (22.88, 103.30), (22.72, 103.45),
    (22.88, 103.65), (22.62, 103.95), (22.92, 104.10), (22.80, 104.45), (22.95, 104.65), (23.15, 104.80),
    (23.40, 105.10), (23.50, 105.33), (23.32, 105.65), (23.15, 105.90), (23.02, 106.15), (22.97, 106.55),
    (22.95, 106.80), (22.65, 106.90), (22.35, 106.72), (22.05, 106.80), (21.90, 107.10), (21.72, 107.40),
    (21.65, 107.85), (21.60, 108.10), (21.00, 108.20), (20.00, 108.00), (18.50, 107.00), (17.30, 107.60),
    (16.50, 108.60), (15.50, 109.40), (13.50, 109.60), (12.50, 109.70), (11.20, 109.40), (10.20, 109.20),
    (9.50, 107.50), (8.30, 107.00), (8.20, 104.60), (9.10, 103.20), (10.00, 103.60), (10.48, 103.75),
    (10.45, 104.10), (10.40, 104.35), (10.55, 104.50), (10.62, 104.85), (10.98, 105.02), (11.00, 105.15),
    (11.02, 105.45), (11.00, 105.80), (10.93, 106.05), (11.05, 106.10), (11.15, 105.92), (11.35, 105.78),
    (11.70, 105.75), (11.80, 105.95), (11.78, 106.35), (11.95, 106.38), (12.08, 106.65), (12.18, 107.00),
    (12.38, 107.35), (12.75, 107.42), (13.05, 107.42), (13.60, 107.30), (14.00, 107.28), (14.45, 107.30),
    (14.80, 107.40), (15.20, 107.42), (15.40, 107.20), (15.85, 107.05), (16.10, 106.95), (16.25, 106.80),
    (16.55, 106.45), (16.85, 106.40), (17.10, 106.20), (17.35, 105.95), (17.65, 105.55), (17.95, 105.50),
    (18.32, 105.00), (18.65, 104.85), (18.85, 104.45), (19.05, 104.10), (19.25, 103.78), (19.55, 103.95),
    (19.72, 104.10), (19.95, 104.45), (20.30, 104.45), (20.50, 104.35), (20.75, 104.28), (20.90, 104.10),
    (20.85, 103.80), (20.65, 103.60), (20.75, 103.25), (21.05, 103.00), (21.30, 102.80), (21.65, 102.80),
    (21.80, 102.60), (22.05, 102.40), (22.20, 102.10),
)
_HOANG_SA = (15.7, 17.2, 111.0, 113.0)
_TRUONG_SA = (6.5, 12.0, 111.3, 117.5)

_LONG_NUMBER = re.compile(r"\+?\d(?:[\s.\-()]{0,2}\d){5,}")
_EMAIL = re.compile(r"[^\s,;]+@[^\s,;]+")


def in_vietnam(lat: float, lng: float) -> bool:
    for south, north, west, east in (_HOANG_SA, _TRUONG_SA):
        if south <= lat <= north and west <= lng <= east:
            return True
    inside = False
    for (lat1, lng1), (lat2, lng2) in zip(_MAINLAND, _MAINLAND[1:] + _MAINLAND[:1]):
        if (lat1 > lat) != (lat2 > lat) and lng < lng1 + (lat - lat1) * (lng2 - lng1) / (lat2 - lat1):
            inside = not inside
    return inside


def read_location(lat: Optional[float], lng: Optional[float]) -> Optional[Point]:
    """None when no place was given; a place outside Viet Nam or half a pair is refused."""
    if lat is None and lng is None:
        return None
    if lat is None or lng is None:
        raise HTTPException(
            status_code=400,
            detail={"code": "INCOMPLETE_LOCATION", "message": "Vị trí phải có đủ vĩ độ và kinh độ"},
        )
    if not (math.isfinite(lat) and math.isfinite(lng) and abs(lat) <= 90 and abs(lng) <= 180):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_LOCATION", "message": "Vị trí không hợp lệ"},
        )
    if not in_vietnam(lat, lng):
        raise HTTPException(
            status_code=400,
            detail={"code": "LOCATION_OUTSIDE_VIETNAM", "message": "Vị trí phải nằm trong lãnh thổ Việt Nam"},
        )
    return float(lat), float(lng)


def public_point(lat: float, lng: float) -> Point:
    return round(float(lat), PUBLIC_DECIMALS), round(float(lng), PUBLIC_DECIMALS)


def hide_contacts(text: str) -> str:
    return _LONG_NUMBER.sub("•••", _EMAIL.sub("•••", text or ""))


def moderated_location(report: Dict[str, Any], lat: Optional[float], lng: Optional[float], remove: bool) -> Optional[Point]:
    """The place an administrator typed wins over the reporter's own."""
    if remove:
        return None
    if lat is None and lng is None:
        lat, lng = report.get("lat"), report.get("lng")
    return read_location(lat, lng)


def alert_title(report: Dict[str, Any]) -> str:
    incident = str(report.get("incident_type") or "")
    kind = incident if incident in INCIDENT_LABELS else "OTHER"
    return f"Cảnh báo lừa đảo ({kind}): {hide_contacts(str(report.get('description') or ''))[:90]}"


def push_payload(alert: Dict[str, Any], incident_type: str) -> Dict[str, str]:
    """What every subscribed phone receives; each phone decides by itself whether it is close enough."""
    lat, lng = public_point(alert["lat"], alert["lng"])
    label = INCIDENT_LABELS.get(incident_type, "Lừa đảo")
    return {
        "type": "AREA_ALERT",
        "alert_id": str(alert["id"]),
        "title": "Cảnh báo lừa đảo gần bạn",
        "body": f"{label}. Mở SmartGuard để xem trên bản đồ.",
        "lat": str(lat),
        "lng": str(lng),
        "radius_m": str(ALERT_RADIUS_M),
        "risk_level": str(alert.get("risk_level") or "CRITICAL"),
        "reported_at": str(alert.get("reported_at") or ""),
    }
