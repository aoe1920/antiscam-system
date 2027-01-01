import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from backend.app.core.area import read_location
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import decode_access_token, optional_active_caller, require_admin_token
from backend.app.services.report_entities import reporter_hash
from backend.app.services.reputation_service import ReputationService
from backend.app.services.storage_service import SupabaseStorageAdapter
from backend.app.services.url_service import UrlService
from backend.app.services.vision_service import VisionService

router = APIRouter(prefix="/reports", tags=["Reports"])

REPORT_STORE: List[Dict[str, Any]] = []
VALID_REPORT_ENTITY_TYPES = ("bank_account", "phone_number", "domain", "social_profile")


def normalize_and_validate_report_entity(entity_type: str, entity_value: str) -> tuple[str, str]:
    etype = (entity_type or "").strip().lower()
    if etype not in VALID_REPORT_ENTITY_TYPES:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_ENTITY_TYPE", "message": "Loại thực thể báo cáo không hợp lệ"},
        )
    raw_val = (entity_value or "").strip()
    if not raw_val:
        raise HTTPException(
            status_code=400,
            detail={"code": "EMPTY_ENTITY_VALUE", "message": "Định danh thực thể bị tố cáo không được để trống"},
        )
    if etype == "phone_number":
        cleaned_phone = re.sub(r"[\s.\-()]", "", raw_val)
        if cleaned_phone.startswith("+84"):
            cleaned_phone = "0" + cleaned_phone[3:]
        elif cleaned_phone.startswith("84") and len(cleaned_phone) in (11, 12):
            cleaned_phone = "0" + cleaned_phone[2:]
        if not re.fullmatch(r"0\d{8,10}", cleaned_phone):
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_PHONE_NUMBER", "message": "Số điện thoại bị tố cáo không đúng định dạng Việt Nam"},
            )
        return etype, cleaned_phone
    if etype == "bank_account":
        cleaned_acc = re.sub(r"[\s.\-]", "", raw_val)
        if not re.fullmatch(r"[A-Za-z0-9]{6,25}", cleaned_acc):
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_BANK_ACCOUNT", "message": "Số tài khoản ngân hàng không hợp lệ (6–25 ký tự chữ hoặc số)"},
            )
        return etype, cleaned_acc
    if etype == "domain":
        try:
            info = UrlService.normalize_url(raw_val)
        except Exception:
            info = {"domain": ""}
        if not info.get("domain") or "." not in info["domain"]:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_DOMAIN", "message": "Tên miền hoặc đường dẫn bị tố cáo không hợp lệ"},
            )
        return etype, info["domain"]
    return etype, raw_val[:255]


@router.post("/submit", status_code=status.HTTP_201_CREATED, summary="Gửi báo cáo tố cáo kèm ảnh bằng chứng")
def submit_report(
    request: Request,
    entity_type: str = Form(...),
    entity_value: str = Form(...),
    incident_type: str = Form(...),
    description: str = Form(...),
    evidence_image: UploadFile = File(...),
    reporter_id: Optional[str] = Form(None),
    lat: Optional[float] = Form(None),
    lng: Optional[float] = Form(None),
    authorization: Optional[str] = Depends(optional_active_caller),
):
    etype, normalized_value = normalize_and_validate_report_entity(entity_type, entity_value)
    location = read_location(lat, lng)
    clean_desc = (description or "").strip()
    if len(clean_desc) < 5:
        raise HTTPException(
            status_code=400,
            detail={"code": "SHORT_DESCRIPTION", "message": "Nội dung mô tả vụ việc quá ngắn"},
        )

    raw_bytes = evidence_image.file.read(VisionService.MAX_IMAGE_BYTES + 1)
    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail={"code": "EMPTY_EVIDENCE", "message": "Ảnh bằng chứng không được để trống"},
        )
    if len(raw_bytes) > VisionService.MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail={"code": "IMAGE_TOO_LARGE", "message": "Tệp ảnh bằng chứng vượt quá giới hạn 5MB"},
        )

    try:
        phash = VisionService.compute_phash(raw_bytes)
    except Exception:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_IMAGE", "message": "Không thể xử lý tệp ảnh bằng chứng"},
        )

    claims = None
    if authorization and authorization.startswith("Bearer "):
        claims = decode_access_token(authorization.split("Bearer ", 1)[1].strip())
    is_authenticated = claims is not None
    client_host = request.client.host if request.client else "anonymous"
    effective_reporter = (
        (claims.get("phone") or claims.get("sub"))
        if claims
        else (reporter_id.strip() if reporter_id and reporter_id.strip() else f"anon:{client_host}")
    )

    submitted_at = time.time()
    integrity = ReputationService.evaluate_report_submission(
        reporter_key=str(effective_reporter),
        is_authenticated=is_authenticated,
        entity_type=etype,
        entity_value=normalized_value,
        description=clean_desc,
        evidence_phash=phash,
        existing_reports=list(REPORT_STORE),
        now_ts=submitted_at,
    )

    report_id = str(uuid.uuid4()) if SupabasePgStore.is_enabled() else f"rep_{uuid.uuid4().hex[:8]}"
    evidence_url = SupabaseStorageAdapter.upload_evidence_image(
        raw_bytes,
        filename=evidence_image.filename,
        content_type=evidence_image.content_type or "image/png",
    )
    record = {
        "report_id": report_id,
        "reporter_id": str(effective_reporter),
        "entity_type": etype,
        "entity_value": normalized_value,
        "incident_type": incident_type.strip().upper(),
        "description": clean_desc,
        "status": "PENDING_VERIFICATION",
        "sync_status": "PENDING",
        "evidence_phash": phash,
        "evidence_url": evidence_url,
        "spam_flagged": integrity["spam_flagged"],
        "spam_reasons": integrity["spam_reasons"],
        "review_queue": integrity["review_queue"],
        "reporter_reputation": integrity["reporter_reputation"],
        "reporter_trust_tier": integrity["reporter_trust_tier"],
        "lat": location[0] if location else None,
        "lng": location[1] if location else None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    record["reporter_hash"] = reporter_hash(record)
    try:
        db_id = SupabasePgStore.insert_report(record)
    except Exception:
        ReputationService.withdraw_report_submission(str(effective_reporter), integrity["spam_flagged"], submitted_at)
        raise
    if db_id:
        record["report_id"] = db_id
        report_id = db_id
    REPORT_STORE.insert(0, record)

    return {
        "success": True,
        "data": {
            "report_id": report_id,
            "status": "PENDING_VERIFICATION",
            "evidence_phash": phash,
            "evidence_url": evidence_url,
            "spam_flagged": integrity["spam_flagged"],
            "spam_reasons": integrity["spam_reasons"],
            "review_queue": integrity["review_queue"],
            "reporter_reputation": integrity["reporter_reputation"],
            "reporter_trust_tier": integrity["reporter_trust_tier"],
            "has_location": location is not None,
            "message": "Báo cáo đã được tiếp nhận và chuyển đến hàng đợi thẩm định",
        },
    }


@router.get("/reputation/{reporter_id}", summary="Xem điểm uy tín và phân hạng tin cậy của người báo cáo")
async def get_reporter_reputation(reporter_id: str):
    profile = ReputationService.get_reputation(
        reporter_id,
        is_authenticated=not reporter_id.startswith("anon:"),
        reports_snapshot=list(REPORT_STORE),
    )
    return {
        "success": True,
        "data": profile,
        "message": "Lấy hồ sơ uy tín người báo cáo thành công",
    }


@router.get("", summary="Danh sách báo cáo tố cáo gần đây", dependencies=[Depends(require_admin_token)])
def list_reports(
    limit: int = Query(20, ge=1, le=100),
):
    pg_rows = SupabasePgStore.list_reports(limit=limit)
    source = pg_rows if pg_rows else REPORT_STORE[: max(1, min(limit, 100))]
    from backend.app.api.v1.endpoints.report_entities import suggested_entities
    return {
        "success": True,
        "data": [
            {
                **{key: value for key, value in item.items() if key != "reporter_hash"},
                "suggested_entities": suggested_entities(item),
            }
            for item in source
        ],
        "message": "Lấy danh sách báo cáo thành công",
    }
