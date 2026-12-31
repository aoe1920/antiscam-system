import hashlib
import re
import uuid
from contextlib import nullcontext
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field

from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.api.v1.endpoints.sos import REGIONAL_ALERTS
from backend.app.core.account_status import ensure_account_active
from backend.app.core.database import get_neo4j_driver
from backend.app.core.pg_admin import AdminPgStore
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import AsyncTaskQueue
from backend.app.core.security import decode_access_token, optional_active_caller, require_admin_token
from backend.app.services import dispute_service
from backend.app.services.dispute_service import DISPUTE_STORE
from backend.app.services.repositories import AuditRepository, ConfigRepository, OutboxSyncService
from backend.app.services.reputation_service import ReputationService
from backend.app.services.storage_service import DocumentStoreError, PrivateDocumentStore, UnusablePhoto, clean_photo
from backend.app.services.vision_service import VisionService

router = APIRouter(prefix="/disputes", tags=["Disputes"])

REQUIRED_PHOTOS = {"front": "ảnh CCCD mặt trước", "back": "ảnh CCCD mặt sau"}
PHOTO_NAMES = {**REQUIRED_PHOTOS, "bank": "ảnh giấy xác nhận của ngân hàng"}
FIELD_RULES = {
    "report_id": (3, 64, "Mã báo cáo chưa đúng"),
    "applicant_name": (2, 100, "Họ tên cần từ 2 đến 100 ký tự"),
    "applicant_phone": (9, 20, "Số điện thoại chưa đúng"),
    "citizen_id": (9, 20, "Số CCCD chưa đúng"),
    "reason": (10, 5000, "Lý do khiếu nại cần ít nhất 10 ký tự"),
}


class DisputeTrackRequest(BaseModel):
    dispute_id: str = Field(..., min_length=3, max_length=64)
    applicant_phone: str = Field(..., min_length=9, max_length=20)


def _refuse(status_code: int, code: str, message: str, **extra: Any) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message, **extra})


def _phone_key(raw: Optional[str]) -> str:
    phone = re.sub(r"[\s.\-()]", "", raw or "")
    return re.sub(r"^(?:\+84|84(?=\d{9}$))", "0", phone)


def _read_photos(photos: Dict[str, Optional[UploadFile]]) -> Dict[str, bytes]:
    raw = {
        kind: upload.file.read(VisionService.MAX_IMAGE_BYTES + 1)
        for kind, upload in photos.items()
        if upload is not None
    }
    raw = {kind: content for kind, content in raw.items() if content}
    missing = [kind for kind in REQUIRED_PHOTOS if kind not in raw]
    if len(missing) == len(REQUIRED_PHOTOS):
        raise _refuse(
            400,
            "DISPUTE_DOCUMENTS_REQUIRED",
            "Cần gửi kèm ảnh CCCD mặt trước và mặt sau. Nếu ứng dụng chưa có chỗ chọn ảnh, "
            "vui lòng cập nhật ứng dụng hoặc gửi khiếu nại trên trang web SmartGuard.",
            missing=missing,
        )
    if missing:
        raise _refuse(
            400, "DISPUTE_DOCUMENTS_REQUIRED", f"Còn thiếu {REQUIRED_PHOTOS[missing[0]]}.", missing=missing
        )
    cleaned = {}
    for kind, content in raw.items():
        if len(content) > VisionService.MAX_IMAGE_BYTES:
            raise _refuse(413, "IMAGE_TOO_LARGE", f"Tệp {PHOTO_NAMES[kind]} lớn hơn 5 MB. Hãy chọn ảnh nhỏ hơn.")
        try:
            cleaned[kind] = clean_photo(content)
        except UnusablePhoto:
            raise _refuse(
                400, "INVALID_IMAGE", f"Không mở được {PHOTO_NAMES[kind]}. Hãy chọn ảnh JPG, PNG hoặc WebP khác."
            )
    return cleaned


def _discard(paths: List[Optional[str]]) -> None:
    try:
        PrivateDocumentStore.delete(paths)
    except DocumentStoreError:
        pass


def _store_photos(photos: Dict[str, bytes]) -> Dict[str, str]:
    stored: Dict[str, str] = {}
    try:
        for kind, content in photos.items():
            stored[kind] = PrivateDocumentStore.save(content)
    except DocumentStoreError:
        _discard(list(stored.values()))
        raise _refuse(
            503, "DOCUMENT_UPLOAD_FAILED", "Chưa lưu được ảnh giấy tờ nên hồ sơ chưa được gửi. Thử lại sau ít phút."
        )
    return stored


def _signed_in(authorization: Optional[str]) -> Dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise _refuse(401, "DISPUTE_AUTH_REQUIRED", "Vui lòng đăng nhập để xem hồ sơ khiếu nại của bạn")
    claims = decode_access_token(authorization.split("Bearer ", 1)[1].strip())
    if not claims or not claims.get("phone"):
        raise _refuse(401, "TOKEN_EXPIRED_OR_INVALID", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn")
    ensure_account_active(str(claims["phone"]))
    return claims


def _find(dispute_id: str) -> Dict[str, Any]:
    dispute = SupabasePgStore.get_dispute_by_id(dispute_id) or next(
        (d for d in list(DISPUTE_STORE) if d["dispute_id"] == dispute_id), None
    )
    if dispute is None:
        raise _refuse(404, "DISPUTE_NOT_FOUND", "Không tìm thấy hồ sơ khiếu nại")
    return dispute


@router.post("/submit", status_code=status.HTTP_201_CREATED, summary="Gửi khiếu nại chính chủ kèm ảnh giấy tờ (FR-5.3, TC-30)")
def submit_dispute(
    report_id: Optional[str] = Form(None),
    applicant_name: Optional[str] = Form(None),
    applicant_phone: Optional[str] = Form(None),
    citizen_id: Optional[str] = Form(None, description="Số CCCD dùng để băm SHA-256, không lưu dạng rõ"),
    reason: Optional[str] = Form(None),
    citizen_id_front: Optional[UploadFile] = File(None),
    citizen_id_back: Optional[UploadFile] = File(None),
    bank_confirmation: Optional[UploadFile] = File(None),
    authorization: Optional[str] = Depends(optional_active_caller),
):
    photos = _read_photos({"front": citizen_id_front, "back": citizen_id_back, "bank": bank_confirmation})
    form = {
        "report_id": report_id,
        "applicant_name": applicant_name,
        "applicant_phone": applicant_phone,
        "citizen_id": citizen_id,
        "reason": reason,
    }
    form = {name: (value or "").strip() for name, value in form.items()}
    for name, (shortest, longest, message) in FIELD_RULES.items():
        if not shortest <= len(form[name]) <= longest:
            raise _refuse(422, "INVALID_DISPUTE", f"{message}.", field=name)

    report = next((r for r in REPORT_STORE if r["report_id"] == form["report_id"]), None)
    if report is None:
        report = SupabasePgStore.get_report_by_id(form["report_id"])
    if report is None:
        raise _refuse(404, "REPORT_NOT_FOUND", "Không tìm thấy mã báo cáo bị khiếu nại")

    auth_phone: Optional[str] = None
    if authorization and authorization.startswith("Bearer "):
        claims = decode_access_token(authorization.split("Bearer ", 1)[1].strip())
        if claims and claims.get("phone"):
            auth_phone = str(claims["phone"]).strip()

    auto_eval = ReputationService.evaluate_dispute_verification(
        report=report,
        applicant_phone=form["applicant_phone"],
        citizen_id=form["citizen_id"],
        reason=form["reason"],
        has_id_photos=True,
        authenticated_phone=auth_phone,
        all_reports=list(REPORT_STORE),
    )

    now_utc = datetime.now(timezone.utc)
    sla_hours = int(ConfigRepository.get_all().get("dispute_deadline_hours", 48))
    stored = _store_photos(photos)
    record = {
        "dispute_id": f"dsp_{uuid.uuid4().hex[:8]}",
        **{name: value for name, value in form.items() if name != "citizen_id"},
        "applicant_account": auth_phone,
        "citizen_id_hash": hashlib.sha256(form["citizen_id"].encode("utf-8")).hexdigest(),
        "citizen_id_front_url": stored["front"],
        "citizen_id_back_url": stored["back"],
        "bank_confirmation_url": stored.get("bank"),
        "status": "ACCEPTED" if auto_eval["auto_accepted"] else "PROCESSING",
        "sync_status": "PENDING",
        "auto_verification": auto_eval,
        "resolved_at": now_utc.isoformat() if auto_eval["auto_accepted"] else None,
        "resolution_note": (
            "Hệ thống tự động xác minh chính chủ và gỡ cảnh báo"
            if auto_eval["auto_accepted"]
            else None
        ),
        "deadline_at": dispute_service.working_deadline(now_utc, sla_hours).isoformat(),
        "created_at": now_utc.isoformat(),
    }
    with OutboxSyncService.DECISION_LOCK if auto_eval["auto_accepted"] else nullcontext():
        try:
            record["dispute_id"] = SupabasePgStore.insert_dispute(record) or record["dispute_id"]
        except Exception:
            _discard(list(stored.values()))
            raise
        if auto_eval["auto_accepted"]:
            report["status"] = "DISPUTED"
            record["sync_status"] = OutboxSyncService.sync_accepted_dispute(report, neo4j_driver=get_neo4j_driver())
            REGIONAL_ALERTS[:] = [a for a in REGIONAL_ALERTS if a.get("id") != form["report_id"]]
            ReputationService.record_moderation_outcome(report.get("reporter_id"), "DISPUTED")
    if auto_eval["auto_accepted"]:
        AuditRepository.record(
            action="AUTO_RESOLVE_DISPUTE",
            target_table="disputes",
            target_id=record["dispute_id"],
            old_values={"status": "PROCESSING"},
            new_values={"status": "ACCEPTED", "verification_tier": auto_eval["verification_tier"]},
        )
    DISPUTE_STORE.insert(0, record)
    AsyncTaskQueue.fire_and_forget(dispute_service.purge_old_documents_now_and_then)

    msg = (
        "Khiếu nại chính chủ đã được hệ thống xác minh tự động và gỡ nhãn cảnh báo ngay lập tức"
        if auto_eval["auto_accepted"]
        else f"Đã tiếp nhận khiếu nại chính chủ (hạn xử lý tối đa {sla_hours} giờ làm việc)"
    )
    return {
        "success": True,
        "data": {
            **dispute_service.applicant_view(record),
            "sync_status": record["sync_status"],
            "auto_verification": auto_eval,
        },
        "message": msg,
    }


@router.get("/mine", summary="Hồ sơ khiếu nại của tài khoản đang đăng nhập")
def list_my_disputes(authorization: Optional[str] = Header(None)):
    phone = str(_signed_in(authorization)["phone"]).strip()
    rows = (
        AdminPgStore.disputes_of(phone)
        if SupabasePgStore.is_enabled()
        else [d for d in list(DISPUTE_STORE) if d.get("applicant_account") == phone]
    )
    return {
        "success": True,
        "data": [dispute_service.applicant_view(d) for d in rows],
        "message": "Lấy hồ sơ khiếu nại của bạn thành công",
    }


@router.post("/track", summary="Xem kết quả khiếu nại bằng mã hồ sơ và số điện thoại đã gửi")
def track_dispute(payload: DisputeTrackRequest):
    not_found = _refuse(
        404, "DISPUTE_NOT_FOUND", "Không tìm thấy hồ sơ. Kiểm tra lại mã hồ sơ và số điện thoại đã dùng khi gửi."
    )
    try:
        dispute = _find(payload.dispute_id.strip())
    except HTTPException:
        raise not_found
    if _phone_key(dispute.get("applicant_phone")) != _phone_key(payload.applicant_phone):
        raise not_found
    return {
        "success": True,
        "data": dispute_service.tracking_view(dispute),
        "message": "Lấy tình trạng hồ sơ thành công",
    }


@router.get("/documents/{token}", include_in_schema=False)
def open_local_document(token: str):
    """Only answers on a development server, where photos are kept in memory."""
    photo = PrivateDocumentStore.open_local(token)
    if photo is None:
        raise _refuse(404, "DOCUMENT_NOT_FOUND", "Đường dẫn xem ảnh đã hết hạn")
    return Response(photo, media_type="image/jpeg")


@router.get("/{dispute_id}", summary="Xem một hồ sơ khiếu nại của chính mình")
def get_my_dispute(dispute_id: str, authorization: Optional[str] = Header(None)):
    phone = str(_signed_in(authorization)["phone"]).strip()
    dispute = _find(dispute_id)
    owner = dispute.get("applicant_account") or AdminPgStore.dispute_owner(dispute_id)
    if owner != phone:
        raise _refuse(403, "DISPUTE_IDENTITY_MISMATCH", "Hồ sơ này không thuộc tài khoản của bạn")
    return {
        "success": True,
        "data": dispute_service.applicant_view(dispute),
        "message": "Lấy hồ sơ khiếu nại thành công",
    }


@router.get("", summary="Danh sách hồ sơ khiếu nại chính chủ, quá hạn đứng đầu", dependencies=[Depends(require_admin_token)])
def list_disputes(
    limit: int = Query(20, ge=1, le=100),
):
    AsyncTaskQueue.fire_and_forget(dispute_service.purge_old_documents_now_and_then)
    rows = SupabasePgStore.list_disputes(limit=limit) or list(DISPUTE_STORE)
    return {
        "success": True,
        "data": [dispute_service.admin_view(d) for d in dispute_service.waiting_first(rows)[:limit]],
        "message": "Lấy danh sách khiếu nại thành công",
    }
