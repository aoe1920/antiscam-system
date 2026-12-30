import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel, Field

from backend.app.api.v1.endpoints import sos as sos_module
from backend.app.api.v1.endpoints.sos import _normalize_vn_phone, _verify_sos_caller_identity
from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.family_service import FamilyError, family_service
from backend.app.services.web_push_service import WebPushService

router = APIRouter(tags=["Family"])

_B64URL = re.compile(r"^[A-Za-z0-9_\-=]+$")


class InviteRequest(BaseModel):
    phone: str = Field(..., min_length=9, max_length=15)
    member_phone: str = Field(..., min_length=9, max_length=15)


class RespondRequest(BaseModel):
    phone: str = Field(..., min_length=9, max_length=15)
    family_id: str = Field(..., min_length=1, max_length=64)
    accept: bool


class PhoneRequest(BaseModel):
    phone: str = Field(..., min_length=9, max_length=15)


class MuteRequest(BaseModel):
    phone: str = Field(..., min_length=9, max_length=15)
    member_phone: str = Field(..., min_length=9, max_length=15)
    muted: bool


class PushKeys(BaseModel):
    p256dh: str = Field(..., min_length=16, max_length=256)
    auth: str = Field(..., min_length=8, max_length=64)


class PushSubscription(BaseModel):
    endpoint: str = Field(..., min_length=12, max_length=2048)
    keys: PushKeys


class SubscribeRequest(BaseModel):
    phone: str = Field(..., min_length=9, max_length=15)
    subscription: PushSubscription
    user_agent: str = Field("", max_length=255)


class UnsubscribeRequest(BaseModel):
    phone: str = Field(..., min_length=9, max_length=15)
    endpoint: str = Field(..., min_length=12, max_length=2048)


def _me(phone: str, authorization: Optional[str], allow_locked: bool = False) -> str:
    if not authorization:
        raise HTTPException(
            status_code=401,
            detail={"code": "FAMILY_AUTH_REQUIRED", "message": "Vui lòng đăng nhập để dùng tính năng gia đình"},
        )
    me = _normalize_vn_phone(phone)
    _verify_sos_caller_identity([me], authorization, allow_locked=allow_locked)
    return me


def _run(fn, *args) -> Dict[str, Any]:
    try:
        return fn(*args)
    except FamilyError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"code": exc.code, "message": exc.message})


def _ok(data: Any, message: str) -> Dict[str, Any]:
    return {"success": True, "data": data, "message": message}


@router.get("/family", summary="Gia đình của tôi: thành viên, tình trạng và lời mời đang chờ")
def get_family(phone: str = Query(..., min_length=9, max_length=15), authorization: Optional[str] = Header(None)):
    me = _me(phone, authorization)
    return _ok(_run(family_service.view, me), "Lấy thông tin gia đình thành công")


@router.post("/family/invite", summary="Mời một số điện thoại vào gia đình; chưa có gia đình thì tạo mới")
def invite_member(payload: InviteRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization)
    target = _normalize_vn_phone(payload.member_phone)
    return _ok(_run(family_service.invite, me, target), "Đã gửi lời mời vào gia đình")


@router.post("/family/respond", summary="Đồng ý hoặc từ chối lời mời vào gia đình")
def respond_invite(payload: RespondRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization)
    data = _run(family_service.respond, me, payload.family_id.strip(), payload.accept)
    return _ok(data, "Đã vào gia đình" if payload.accept else "Đã từ chối lời mời")


@router.post("/family/leave", summary="Rời khỏi gia đình; người tạo rời thì chuyển quyền cho thành viên vào sớm nhất")
def leave_family(payload: PhoneRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization)
    return _ok(_run(family_service.leave, me), "Đã rời khỏi gia đình")


@router.post("/family/remove", summary="Người tạo gia đình mời một thành viên ra khỏi gia đình hoặc rút lời mời")
def remove_member(payload: InviteRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization)
    target = _normalize_vn_phone(payload.member_phone)
    return _ok(_run(family_service.remove, me, target), "Đã mời thành viên ra khỏi gia đình")


@router.post("/family/mute", summary="Bật hoặc tắt thông báo khẩn cấp từ một thành viên")
def mute_member(payload: MuteRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization)
    target = _normalize_vn_phone(payload.member_phone)
    data = _run(family_service.mute, me, target, payload.muted)
    return _ok(data, "Đã tắt thông báo từ người này" if payload.muted else "Đã bật lại thông báo từ người này")


@router.get("/family/alerts", summary="Cảnh báo khẩn cấp gần đây của các thành viên trong gia đình")
def family_alerts(
    phone: str = Query(..., min_length=9, max_length=15),
    limit: int = Query(20, ge=1, le=50),
    authorization: Optional[str] = Header(None),
):
    me = _me(phone, authorization)
    view = _run(family_service.view, me)
    family = view["family"]
    members = [m for m in family["members"] if m["status"] == "active" and not m["is_me"]] if family else []
    names = {m["phone"]: m["full_name"] for m in members}
    phones = list(names)
    rows = SupabasePgStore.list_sos_alerts_for(phones, limit)
    if rows is None:
        rows = [
            {
                "alert_id": e["alert_id"],
                "user_phone": e.get("user_phone"),
                "suspicious_entity": e.get("suspicious_entity"),
                "credit_score": e.get("credit_score"),
                "lat": e.get("lat"),
                "lng": e.get("lng"),
                "sent_time": e.get("sent_time"),
            }
            for e in reversed(list(sos_module.SOS_EVENTS_LOG))
            if e.get("user_phone") in names
        ][:limit]
    alerts: List[Dict[str, Any]] = [dict(r, full_name=names.get(r.get("user_phone"))) for r in rows]
    return _ok({"phone": me, "alerts": alerts}, "Lấy cảnh báo gia đình thành công")


@router.get("/push/web/public-key", summary="Khoá công khai VAPID để trình duyệt đăng ký nhận thông báo")
async def web_push_key():
    key = WebPushService.public_key()
    return _ok({"enabled": key is not None, "public_key": key}, "Lấy khoá Web Push thành công")


@router.post("/push/web/subscribe", summary="Đăng ký trình duyệt nhận thông báo khẩn cấp")
def web_push_subscribe(payload: SubscribeRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization, allow_locked=True)
    sub = payload.subscription
    if not sub.endpoint.startswith("https://") or any(ch.isspace() for ch in sub.endpoint):
        raise HTTPException(status_code=400, detail={"code": "INVALID_PUSH_ENDPOINT", "message": "Địa chỉ nhận thông báo không hợp lệ"})
    if not _B64URL.match(sub.keys.p256dh) or not _B64URL.match(sub.keys.auth):
        raise HTTPException(status_code=400, detail={"code": "INVALID_PUSH_KEYS", "message": "Khoá mã hoá thông báo không hợp lệ"})
    WebPushService.subscribe(me, sub.endpoint, sub.keys.p256dh, sub.keys.auth, payload.user_agent)
    return _ok({"phone": me, "endpoint": sub.endpoint}, "Đã bật thông báo trên trình duyệt này")


@router.post("/push/web/unsubscribe", summary="Huỷ nhận thông báo trên một trình duyệt")
def web_push_unsubscribe(payload: UnsubscribeRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization, allow_locked=True)
    removed = WebPushService.unsubscribe(me, payload.endpoint)
    return _ok({"phone": me, "removed": removed}, "Đã tắt thông báo trên trình duyệt này")


@router.post("/push/web/test", summary="Gửi thử một thông báo tới các trình duyệt của chính mình")
def web_push_test(payload: PhoneRequest, authorization: Optional[str] = Header(None)):
    me = _me(payload.phone, authorization, allow_locked=True)
    deliveries = WebPushService.send(
        [me],
        {"type": "TEST", "title": "SmartGuard", "body": "Thông báo trên máy tính đã hoạt động.", "url": "/family"},
    )
    if not deliveries:
        raise HTTPException(status_code=404, detail={"code": "NO_WEB_SUBSCRIPTION", "message": "Trình duyệt này chưa bật nhận thông báo"})
    sent = sum(1 for d in deliveries if d["delivery_status"] == "SENT")
    return _ok({"sent": sent, "total": len(deliveries), "deliveries": deliveries}, f"Đã gửi thử tới {sent}/{len(deliveries)} trình duyệt")
