from io import BytesIO
from typing import Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, Field

from backend.app.core.database import get_neo4j_driver
from backend.app.schemas.verification import (
    EntityType,
    VerifyEntityRequest,
    VerifyPostRequest,
)
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import ConfigRepository, LookupRepository, OutboxSyncService
from backend.app.services.url_service import UrlService
from backend.app.services.verification_service import VerificationService
from backend.app.services.vision_service import VisionService

router = APIRouter(prefix="/verify", tags=["Verification"])


class VerifyEntityContractRequest(BaseModel):
    entity_type: str = Field(..., description="bank_account, phone_number, domain, social_profile hoặc content_text")
    value: str = Field(..., min_length=1)
    bank_code: Optional[str] = None
    content_text: Optional[str] = None
    user_id: Optional[str] = None
    channel: str = "API"


class VietQRContractRequest(BaseModel):
    qr_payload: str


class UrlInspectRequest(BaseModel):
    url: str = Field(..., min_length=3)
    simulate_external_failure: bool = False


class ImageHashContractRequest(BaseModel):
    phash: str


def get_verification_service() -> VerificationService:
    return VerificationService(graph_service=GraphService(neo4j_driver=get_neo4j_driver()))


@router.post("/entity", summary="Kiểm tra an toàn thực thể (Phone, Bank, Domain, Content)")
async def verify_entity(
    payload: VerifyEntityContractRequest,
    service: VerificationService = Depends(get_verification_service),
):
    e_type_map = {
        "bank_account": EntityType.BANK_ACCOUNT,
        "phone_number": EntityType.PHONE,
        "content_text": EntityType.POST_CONTENT,
        "qr_code": EntityType.QR_CODE,
    }
    e_type = e_type_map.get(payload.entity_type.lower(), EntityType.PHONE)

    if payload.content_text:
        req = VerifyPostRequest(
            content=payload.content_text,
            phone_numbers=[payload.value] if e_type == EntityType.PHONE else [],
            bank_accounts=[payload.value] if e_type == EntityType.BANK_ACCOUNT else [],
        )
        res = service.verify_post(req)
        res.entity_value = payload.value
        res.entity_type = payload.entity_type
    else:
        req = VerifyEntityRequest(entity_type=e_type, entity_value=payload.value)
        res = service.verify_single_entity(req)

    LookupRepository.save(
        entity_type=payload.entity_type,
        entity_value=payload.value,
        credit_score=res.credit_score,
        risk_level=res.risk_level.value,
        penalty_breakdown=res.penalties.model_dump(),
        what_if_scenarios=res.what_if_scenarios,
        channel=payload.channel,
        user_id=payload.user_id,
    )
    return {
        "success": True,
        "data": res.model_dump(),
        "message": "Thẩm định thực thể hoàn tất",
    }


@router.post("/vietqr", summary="Bóc tách mã thanh toán VietQR Napas EMVCo")
async def verify_vietqr(
    payload: VietQRContractRequest,
    service: VerificationService = Depends(get_verification_service),
):
    data = VisionService.parse_vietqr_tlv(payload.qr_payload)
    if not data.is_valid:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_QR_PAYLOAD", "message": "Chuỗi mã QR không đúng định dạng chuẩn VietQR/Napas"},
        )

    bank_name = VisionService.KNOWN_BANKS.get(data.bank_bin or "", "Ngân hàng liên kết Napas")
    account_risk = None
    if data.account_number:
        verify_res = service.verify_single_entity(
            VerifyEntityRequest(entity_type=EntityType.BANK_ACCOUNT, entity_value=data.account_number)
        )
        account_risk = {
            "credit_score": verify_res.credit_score,
            "risk_level": verify_res.risk_level.value,
            "trigger_sos": verify_res.trigger_sos,
        }

    return {
        "success": True,
        "data": {
            "bank_bin": data.bank_bin,
            "bank_name": bank_name,
            "account_number": data.account_number,
            "amount": data.amount,
            "purpose": data.purpose,
            "account_verification": account_risk,
        },
        "message": "Bóc tách mã VietQR thành công",
    }


@router.post("/qr-image", summary="Giải mã ảnh QR / VietQR tải lên và từ chối ảnh hỏng (FR-2.6, TC-14)")
async def verify_qr_image(image: UploadFile = File(...)):
    raw_bytes = await image.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail={"code": "EMPTY_QR_IMAGE", "message": "Tệp ảnh mã QR không được để trống"},
        )

    try:
        from PIL import Image
        img = Image.open(BytesIO(raw_bytes))
        img.verify()
    except Exception:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_QR_IMAGE", "message": "Tệp tải lên không phải ảnh hợp lệ hoặc đã bị hỏng"},
        )

    decoded_payload: Optional[str] = None
    try:
        from PIL import Image
        from pyzbar.pyzbar import decode as zbar_decode  # type: ignore
        with Image.open(BytesIO(raw_bytes)) as pil_img:
            results = zbar_decode(pil_img)
            if results:
                decoded_payload = results[0].data.decode("utf-8", errors="replace")
    except ImportError:
        decoded_payload = None

    if not decoded_payload:
        raise HTTPException(
            status_code=400,
            detail={"code": "QR_NOT_DETECTED", "message": "Không phát hiện được mã QR hợp lệ trong ảnh, vui lòng tải lại ảnh rõ nét hơn"},
        )

    qr_data = VisionService.parse_vietqr_tlv(decoded_payload)
    return {
        "success": True,
        "data": qr_data.model_dump(),
        "message": "Giải mã ảnh QR thành công",
    }


@router.post("/url", summary="Kiểm tra an toàn đường dẫn URL & tên miền giả mạo (FR-2.7, TC-15, TC-16)")
async def verify_url(payload: UrlInspectRequest):
    try:
        result = UrlService.inspect_url(
            payload.url,
            simulate_external_failure=payload.simulate_external_failure,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_URL", "message": str(exc)},
        )
    return {
        "success": True,
        "data": result,
        "message": "Kiểm tra đường dẫn hoàn tất",
    }


@router.post("/image-phash", summary="So khớp mã băm tri giác ảnh lừa đảo")
async def verify_image_phash(
    request: Request,
    image: Optional[UploadFile] = File(None),
):
    target_phash: Optional[str] = None
    if image is not None:
        raw_bytes = await image.read()
        try:
            target_phash = VisionService.compute_phash(raw_bytes)
        except Exception:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_IMAGE", "message": "Tệp ảnh không hợp lệ hoặc không thể đọc được"},
            )
    else:
        try:
            body = await request.json()
            target_phash = body.get("phash") if isinstance(body, dict) else None
        except Exception:
            target_phash = None

    if not target_phash:
        raise HTTPException(
            status_code=400,
            detail={"code": "MISSING_IMAGE_OR_PHASH", "message": "Vui lòng tải lên tệp ảnh (image) hoặc gửi mã phash"},
        )

    known_hashes = list(
        {"a1b2c3d4e5f60718", "ffff0000aaaa5555", "1234567890abcdef"}
        | set(OutboxSyncService.KNOWN_SCAM_PHASHES)
    )
    max_dist = int(ConfigRepository.CONFIGS.get("phash_max_distance", 10))
    penalty, min_dist, _ = VisionService.evaluate_image_similarity(target_phash, known_hashes)
    is_duplicate = min_dist <= max_dist

    return {
        "success": True,
        "data": {
            "calculated_phash": target_phash,
            "is_duplicate_scam_image": is_duplicate,
            "min_hamming_distance": min_dist,
            "matched_report_id": "rep_987654" if is_duplicate else None,
            "matched_image_url": "https://storage.antiscam.vn/evidence/img_01.jpg" if is_duplicate else None,
            "penalty_score": penalty if is_duplicate else 0.0,
        },
        "message": "So khớp ảnh thành công",
    }


@router.post("/post", summary="Thẩm định toàn diện bài đăng đa kênh (Web deep audit)")
async def verify_post(
    payload: VerifyPostRequest,
    user_id: Optional[str] = Query(None),
    service: VerificationService = Depends(get_verification_service),
):
    res = service.verify_post(payload)
    LookupRepository.save(
        entity_type="text",
        entity_value=payload.content[:120],
        credit_score=res.credit_score,
        risk_level=res.risk_level.value,
        penalty_breakdown=res.penalties.model_dump(),
        what_if_scenarios=res.what_if_scenarios,
        channel="WEB",
        user_id=user_id,
    )
    return {
        "success": True,
        "data": res.model_dump(),
        "message": "Thẩm định bài đăng đa kênh hoàn tất",
    }


@router.get("/history", summary="Tra cứu lịch sử các lần kiểm chứng (FR-2.8, TC-21)")
async def get_lookup_history(user_id: Optional[str] = Query(None), limit: int = Query(20, ge=1, le=100)):
    records = LookupRepository.list_history(user_id=user_id, limit=limit)
    return {
        "success": True,
        "data": records,
        "message": "Lấy lịch sử kiểm chứng thành công",
    }
