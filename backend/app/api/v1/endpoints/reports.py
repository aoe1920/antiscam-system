import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List
from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.storage_service import SupabaseStorageAdapter
from backend.app.services.vision_service import VisionService

router = APIRouter(prefix="/reports", tags=["Reports"])

REPORT_STORE: List[Dict[str, Any]] = []


@router.post("/submit", status_code=status.HTTP_201_CREATED, summary="Gửi báo cáo tố cáo kèm ảnh bằng chứng")
async def submit_report(
    entity_type: str = Form(...),
    entity_value: str = Form(...),
    incident_type: str = Form(...),
    description: str = Form(...),
    evidence_image: UploadFile = File(...),
):
    raw_bytes = await evidence_image.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail={"code": "EMPTY_EVIDENCE", "message": "Ảnh bằng chứng không được để trống"},
        )

    try:
        phash = VisionService.compute_phash(raw_bytes)
    except Exception:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_IMAGE", "message": "Không thể xử lý tệp ảnh bằng chứng"},
        )

    report_id = f"rep_{uuid.uuid4().hex[:8]}"
    evidence_url = SupabaseStorageAdapter.upload_evidence_image(
        raw_bytes,
        filename=evidence_image.filename,
        content_type=evidence_image.content_type or "image/png",
    )
    record = {
        "report_id": report_id,
        "entity_type": entity_type,
        "entity_value": entity_value.strip(),
        "incident_type": incident_type,
        "description": description.strip(),
        "status": "PENDING_VERIFICATION",
        "evidence_phash": phash,
        "evidence_url": evidence_url,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    REPORT_STORE.insert(0, record)
    SupabasePgStore.insert_report(record)

    return {
        "success": True,
        "data": {
            "report_id": report_id,
            "status": "PENDING_VERIFICATION",
            "evidence_phash": phash,
            "evidence_url": evidence_url,
            "message": "Báo cáo đã được tiếp nhận và chuyển đến hàng đợi thẩm định",
        },
    }


@router.get("", summary="Danh sách báo cáo tố cáo gần đây")
async def list_reports(limit: int = 20):
    return {
        "success": True,
        "data": REPORT_STORE[:max(1, min(limit, 100))],
        "message": "Lấy danh sách báo cáo thành công",
    }
