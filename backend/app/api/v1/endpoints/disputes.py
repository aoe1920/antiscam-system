import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field

from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.repositories import ConfigRepository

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


@router.post("/submit", status_code=status.HTTP_201_CREATED, summary="Gửi khiếu nại chính chủ gỡ nhãn cảnh báo (FR-5.3, TC-30)")
async def submit_dispute(payload: DisputeSubmitRequest):
    report = next((r for r in REPORT_STORE if r["report_id"] == payload.report_id), None)
    if report is None:
        report = SupabasePgStore.get_report_by_id(payload.report_id)
    if report is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "REPORT_NOT_FOUND", "message": "Không tìm thấy mã báo cáo bị khiếu nại"},
        )

    now_utc = datetime.now(timezone.utc)
    sla_hours = int(ConfigRepository.get_all().get("dispute_deadline_hours", 48))
    deadline_dt = _compute_working_hours_deadline(now_utc, working_hours=sla_hours)
    citizen_hash = hashlib.sha256(payload.citizen_id.strip().encode("utf-8")).hexdigest()

    dispute_id = f"dsp_{uuid.uuid4().hex[:8]}"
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
        "status": "PROCESSING",
        "sync_status": "PENDING",
        "deadline_at": deadline_dt.isoformat(),
        "created_at": now_utc.isoformat(),
    }
    db_id = SupabasePgStore.insert_dispute(record)
    if db_id:
        record["dispute_id"] = db_id
    DISPUTE_STORE.insert(0, record)

    return {
        "success": True,
        "data": record,
        "message": f"Đã tiếp nhận khiếu nại chính chủ (hạn xử lý tối đa {sla_hours} giờ làm việc)",
    }


@router.get("", summary="Danh sách hồ sơ khiếu nại chính chủ")
async def list_disputes(limit: int = Query(20, ge=1, le=100)):
    pg_rows = SupabasePgStore.list_disputes(limit=limit)
    if pg_rows:
        return {
            "success": True,
            "data": pg_rows,
            "message": "Lấy danh sách khiếu nại thành công",
        }
    return {
        "success": True,
        "data": DISPUTE_STORE[: max(1, min(limit, 100))],
        "message": "Lấy danh sách khiếu nại thành công",
    }
