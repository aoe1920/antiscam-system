import hashlib
import ipaddress
import urllib.parse
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Header, HTTPException, Query, status
from pydantic import BaseModel, Field

from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.api.v1.endpoints.sos import REGIONAL_ALERTS
from backend.app.core.database import get_neo4j_driver
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import decode_access_token
from backend.app.services.repositories import AuditRepository, ConfigRepository, OutboxSyncService
from backend.app.services.reputation_service import ReputationService

router = APIRouter(prefix="/disputes", tags=["Disputes"])

DISPUTE_STORE: List[Dict[str, Any]] = []


class DisputeSubmitRequest(BaseModel):
    report_id: str = Field(..., min_length=3)
    applicant_name: str = Field(..., min_length=2, max_length=100)
    applicant_phone: str = Field(..., min_length=9, max_length=20)
    citizen_id: str = Field(..., min_length=9, max_length=20, description="Số CCCD dùng để băm SHA-256, không lưu dạng rõ")
    reason: str = Field(..., min_length=10)
    citizen_id_front_url: str = Field("https://storage.smartguard.vn/kyc/front.jpg")
    citizen_id_back_url: str = Field("https://storage.smartguard.vn/kyc/back.jpg")
    bank_confirmation_url: Optional[str] = None


def _compute_working_hours_deadline(start: datetime, working_hours: int = 48) -> datetime:
    current = start
    remaining = working_hours
    while remaining > 0:
        current += timedelta(hours=1)
        if current.weekday() < 5:
            remaining -= 1
    return current


def _validate_safe_document_url(url_val: Optional[str], field_label: str) -> None:
    if url_val is None:
        return
    cleaned = url_val.strip()
    if not cleaned.startswith("https://") or len(cleaned) > 1024 or any(ord(c) < 32 for c in cleaned):
        raise HTTPException(
            status_code=400,
            detail={"code": "UNSAFE_DOCUMENT_URL", "message": f"Đường dẫn tài liệu {field_label} bắt buộc dùng HTTPS hợp lệ"},
        )
    parsed = urllib.parse.urlsplit(cleaned)
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host or "." not in host or host in ("localhost", "0.0.0.0") or host.endswith(".local"):
        raise HTTPException(
            status_code=400,
            detail={"code": "UNSAFE_DOCUMENT_URL", "message": f"Tên miền lưu trữ tài liệu {field_label} không hợp lệ"},
        )
    try:
        ip_obj = ipaddress.ip_address(host)
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved:
            raise HTTPException(
                status_code=400,
                detail={"code": "UNSAFE_DOCUMENT_URL", "message": "Không chấp nhận đường dẫn IP nội bộ cho tài liệu xác minh"},
            )
    except ValueError:
        pass


def _mask_phone(phone: str) -> str:
    p = (phone or "").strip()
    if len(p) < 7:
        return "***"
    return f"{p[:3]}****{p[-3:]}"


def _sanitize_dispute_for_public(item: Dict[str, Any], is_admin_viewer: bool) -> Dict[str, Any]:
    if is_admin_viewer:
        return item
    out = dict(item)
    out["applicant_phone"] = _mask_phone(str(out.get("applicant_phone") or ""))
    out["citizen_id_front_url"] = "[REDACTED_ADMIN_ONLY]"
    out["citizen_id_back_url"] = "[REDACTED_ADMIN_ONLY]"
    if out.get("bank_confirmation_url"):
        out["bank_confirmation_url"] = "[REDACTED_ADMIN_ONLY]"
    return out


@router.post("/submit", status_code=status.HTTP_201_CREATED, summary="Gửi khiếu nại chính chủ gỡ nhãn cảnh báo (FR-5.3, TC-30)")
async def submit_dispute(
    payload: DisputeSubmitRequest,
    authorization: Optional[str] = Header(None),
):
    _validate_safe_document_url(payload.citizen_id_front_url, "CCCD mặt trước")
    _validate_safe_document_url(payload.citizen_id_back_url, "CCCD mặt sau")
    _validate_safe_document_url(payload.bank_confirmation_url, "xác nhận ngân hàng")

    report = next((r for r in REPORT_STORE if r["report_id"] == payload.report_id), None)
    if report is None:
        report = SupabasePgStore.get_report_by_id(payload.report_id)
    if report is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "REPORT_NOT_FOUND", "message": "Không tìm thấy mã báo cáo bị khiếu nại"},
        )

    auth_phone: Optional[str] = None
    if authorization and authorization.startswith("Bearer "):
        claims = decode_access_token(authorization.split("Bearer ", 1)[1].strip())
        if claims and claims.get("phone"):
            auth_phone = str(claims["phone"]).strip()

    auto_eval = ReputationService.evaluate_dispute_verification(
        report=report,
        applicant_phone=payload.applicant_phone,
        citizen_id=payload.citizen_id,
        reason=payload.reason,
        citizen_id_front_url=payload.citizen_id_front_url,
        citizen_id_back_url=payload.citizen_id_back_url,
        bank_confirmation_url=payload.bank_confirmation_url,
        authenticated_phone=auth_phone,
        all_reports=REPORT_STORE,
    )

    now_utc = datetime.now(timezone.utc)
    sla_hours = int(ConfigRepository.get_all().get("dispute_deadline_hours", 48))
    deadline_dt = _compute_working_hours_deadline(now_utc, working_hours=sla_hours)
    citizen_hash = hashlib.sha256(payload.citizen_id.strip().encode("utf-8")).hexdigest()

    dispute_id = f"dsp_{uuid.uuid4().hex[:8]}"
    initial_status = "ACCEPTED" if auto_eval["auto_accepted"] else "PROCESSING"
    initial_sync = "PENDING"
    if auto_eval["auto_accepted"]:
        report["status"] = "DISPUTED"
        initial_sync = OutboxSyncService.sync_accepted_dispute(report, neo4j_driver=get_neo4j_driver())
        REGIONAL_ALERTS[:] = [a for a in REGIONAL_ALERTS if a.get("id") != payload.report_id]
        ReputationService.record_moderation_outcome(report.get("reporter_id"), "DISPUTED")

    record = {
        "dispute_id": dispute_id,
        "report_id": payload.report_id,
        "applicant_name": payload.applicant_name.strip(),
        "applicant_phone": payload.applicant_phone.strip(),
        "citizen_id_hash": citizen_hash,
        "reason": payload.reason.strip(),
        "citizen_id_front_url": payload.citizen_id_front_url,
        "citizen_id_back_url": payload.citizen_id_back_url,
        "bank_confirmation_url": payload.bank_confirmation_url,
        "status": initial_status,
        "sync_status": initial_sync,
        "auto_verification": auto_eval,
        "resolved_at": now_utc.isoformat() if auto_eval["auto_accepted"] else None,
        "resolution_note": (
            "Hệ thống tự động xác minh chính chủ và gỡ cảnh báo"
            if auto_eval["auto_accepted"]
            else None
        ),
        "deadline_at": deadline_dt.isoformat(),
        "created_at": now_utc.isoformat(),
    }
    db_id = SupabasePgStore.insert_dispute(record)
    if db_id:
        record["dispute_id"] = db_id
    if auto_eval["auto_accepted"]:
        SupabasePgStore.resolve_dispute(
            dispute_id=record["dispute_id"],
            decision="ACCEPTED",
            sync_status=initial_sync,
            resolution_note=record["resolution_note"] or "Tự động xác minh",
        )
        AuditRepository.record(
            action="AUTO_RESOLVE_DISPUTE",
            target_table="disputes",
            target_id=record["dispute_id"],
            old_values={"status": "PROCESSING"},
            new_values={"status": "ACCEPTED", "verification_tier": auto_eval["verification_tier"]},
        )
    DISPUTE_STORE.insert(0, record)

    msg = (
        "Khiếu nại chính chủ đã được hệ thống xác minh tự động và gỡ nhãn cảnh báo ngay lập tức"
        if auto_eval["auto_accepted"]
        else f"Đã tiếp nhận khiếu nại chính chủ (hạn xử lý tối đa {sla_hours} giờ làm việc)"
    )
    return {
        "success": True,
        "data": record,
        "message": msg,
    }


@router.get("", summary="Danh sách hồ sơ khiếu nại chính chủ")
async def list_disputes(
    limit: int = Query(20, ge=1, le=100),
    authorization: Optional[str] = Header(None),
):
    is_admin_viewer = False
    if authorization and authorization.startswith("Bearer "):
        claims = decode_access_token(authorization.split("Bearer ", 1)[1].strip())
        is_admin_viewer = bool(claims and claims.get("role") == "admin")

    pg_rows = SupabasePgStore.list_disputes(limit=limit)
    rows = pg_rows if pg_rows else DISPUTE_STORE[: max(1, min(limit, 100))]
    return {
        "success": True,
        "data": [_sanitize_dispute_for_public(r, is_admin_viewer=is_admin_viewer) for r in rows],
        "message": "Lấy danh sách khiếu nại thành công",
    }
