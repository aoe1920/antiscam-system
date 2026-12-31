import base64
from io import BytesIO
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Request, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from backend.app.core.config import settings
from backend.app.core.database import get_neo4j_driver
from backend.app.core.runtime_infra import AsyncTaskQueue, HotLookupCache
from backend.app.core.security import decode_access_token, optional_active_caller
from backend.app.schemas.verification import (
    EntityType,
    ProtectionMode,
    VerifyEntityRequest,
    VerifyPostRequest,
)
from backend.app.services import history_search
from backend.app.services.audio_service import AudioService
from backend.app.services.bank_account_service import logo_of
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import ConfigRepository, LookupRepository, OutboxSyncService, normalize_user_key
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
    protection_mode: ProtectionMode = Field(ProtectionMode.STRICT, description="Chỉ áp dụng khi có content_text")


class VietQRContractRequest(BaseModel):
    qr_payload: str
    user_id: Optional[str] = None
    channel: str = "API"


class UrlInspectRequest(BaseModel):
    url: str = Field(..., min_length=3)
    simulate_external_failure: bool = False
    user_id: Optional[str] = None
    channel: str = "API"


class ImageHashContractRequest(BaseModel):
    phash: str


class AsyncVerifyJobRequest(BaseModel):
    task_type: str = Field(..., description="post | url | receipt_base64 | audio_base64")
    content: Optional[str] = None
    url: Optional[str] = None
    file_base64: Optional[str] = None
    filename: Optional[str] = None
    mime_type: Optional[str] = None
    is_realtime_call: bool = False


def get_verification_service() -> VerificationService:
    return VerificationService(graph_service=GraphService(neo4j_driver=get_neo4j_driver()))


@router.post("/entity", summary="Kiểm tra an toàn thực thể (Phone, Bank, Domain, Content)")
def verify_entity(
    payload: VerifyEntityContractRequest,
    authorization: Optional[str] = Header(None),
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
            protection_mode=payload.protection_mode,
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
        user_id=_history_write_owner(payload.user_id, authorization),
        is_whitelisted=res.is_whitelisted,
    )
    return {
        "success": True,
        "data": res.model_dump(),
        "message": "Thẩm định thực thể hoàn tất",
    }


@router.post("/vietqr", summary="Bóc tách mã thanh toán VietQR Napas EMVCo")
def verify_vietqr(
    payload: VietQRContractRequest,
    authorization: Optional[str] = Header(None),
    service: VerificationService = Depends(get_verification_service),
):
    data = VisionService.parse_vietqr_tlv(payload.qr_payload)
    if not data.is_valid:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_QR_PAYLOAD", "message": "Chuỗi mã QR không đúng định dạng chuẩn VietQR/Napas"},
        )

    bank_name = VisionService.resolve_bank_name(data.bank_bin, "Ngân hàng liên kết Napas")
    account_risk = None
    if data.account_number:
        verify_res = service.verify_single_entity(
            VerifyEntityRequest(entity_type=EntityType.BANK_ACCOUNT, entity_value=data.account_number),
            scenario_kind="vietqr",
        )
        account_risk = {
            "credit_score": verify_res.credit_score,
            "risk_level": verify_res.risk_level.value,
            "trigger_sos": verify_res.trigger_sos,
            "is_whitelisted": verify_res.is_whitelisted,
            "what_if_scenarios": verify_res.what_if_scenarios,
            "score_explanation": verify_res.score_explanation,
            "graph_depth": verify_res.graph_depth,
            "graph_path": verify_res.graph_path,
            "graph_note": verify_res.graph_note,
        }
        history_owner = _history_write_owner(payload.user_id, authorization)
        if history_owner:
            LookupRepository.save(
                entity_type="vietqr",
                entity_value=data.account_number,
                credit_score=verify_res.credit_score,
                risk_level=verify_res.risk_level.value,
                penalty_breakdown=verify_res.penalties.model_dump(),
                what_if_scenarios=verify_res.what_if_scenarios,
                channel=payload.channel,
                user_id=history_owner,
                is_whitelisted=verify_res.is_whitelisted,
            )

    return {
        "success": True,
        "data": {
            "bank_bin": data.bank_bin,
            "bank_name": bank_name,
            "bank_logo_url": logo_of(data.bank_bin),
            "account_number": data.account_number,
            "amount": data.amount,
            "purpose": data.purpose,
            "account_verification": account_risk,
        },
        "message": "Bóc tách mã VietQR thành công",
    }


@router.post("/qr-image", summary="Giải mã ảnh QR / VietQR tải lên và từ chối ảnh hỏng (FR-2.6, TC-14)")
def verify_qr_image(image: UploadFile = File(...)):
    raw_bytes = image.file.read(VisionService.MAX_IMAGE_BYTES + 1)
    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail={"code": "EMPTY_QR_IMAGE", "message": "Tệp ảnh mã QR không được để trống"},
        )
    if len(raw_bytes) > VisionService.MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail={"code": "IMAGE_TOO_LARGE", "message": "Tệp ảnh vượt quá giới hạn 5MB"},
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

    decoded_payload = VisionService.decode_qr_image(raw_bytes)
    if not decoded_payload:
        raise HTTPException(
            status_code=400,
            detail={"code": "QR_NOT_DETECTED", "message": "Không phát hiện được mã QR hợp lệ trong ảnh, vui lòng tải lại ảnh rõ nét hơn"},
        )

    qr_data = VisionService.parse_vietqr_tlv(decoded_payload)
    response_data = qr_data.model_dump()
    response_data["bank_name"] = (
        VisionService.resolve_bank_name(qr_data.bank_bin, "Ngân hàng liên kết Napas")
        if qr_data.is_valid
        else None
    )
    response_data["bank_logo_url"] = logo_of(qr_data.bank_bin)
    return {
        "success": True,
        "data": response_data,
        "message": "Giải mã ảnh QR thành công",
    }


@router.post("/url", summary="Kiểm tra an toàn đường dẫn URL & tên miền giả mạo (FR-2.7, TC-15, TC-16)")
def verify_url(
    payload: UrlInspectRequest,
    authorization: Optional[str] = Header(None),
    service: VerificationService = Depends(get_verification_service),
):
    try:
        result = service.verify_link(payload.url, simulate_external_failure=payload.simulate_external_failure)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_URL", "message": str(exc)},
        )
    site = result.get("destination_domain") or result["domain"]
    result["is_whitelisted"] = not result["is_malicious"] and UrlService.is_whitelisted_domain(site)
    history_owner = _history_write_owner(payload.user_id, authorization)
    if history_owner:
        LookupRepository.save(
            entity_type="domain",
            entity_value=result["normalized_url"],
            credit_score=result["credit_score"],
            risk_level=result["risk_level"],
            penalty_breakdown={"url_penalty": result["url_penalty"]},
            what_if_scenarios=result["what_if_scenarios"],
            channel=payload.channel,
            user_id=history_owner,
            is_whitelisted=result["is_whitelisted"],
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
    if image is None:
        try:
            body = await request.json()
            target_phash = body.get("phash") if isinstance(body, dict) else None
        except Exception:
            target_phash = None
    return await run_in_threadpool(_match_image, image, target_phash)


def _match_image(image: Optional[UploadFile], target_phash: Optional[str]) -> Dict[str, Any]:
    if image is not None:
        raw_bytes = image.file.read(VisionService.MAX_IMAGE_BYTES + 1)
        if len(raw_bytes) > VisionService.MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=413,
                detail={"code": "IMAGE_TOO_LARGE", "message": "Tệp ảnh vượt quá giới hạn 5MB"},
            )
        try:
            target_phash = VisionService.compute_phash(raw_bytes)
        except Exception:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_IMAGE", "message": "Tệp ảnh không hợp lệ hoặc không thể đọc được"},
            )

    if not target_phash:
        raise HTTPException(
            status_code=400,
            detail={"code": "MISSING_IMAGE_OR_PHASH", "message": "Vui lòng tải lên tệp ảnh (image) hoặc gửi mã phash"},
        )

    from backend.app.core.pg_store import SupabasePgStore

    known_hashes = list(set(SupabasePgStore.fetch_approved_phashes()) | set(OutboxSyncService.APPROVED_PHASHES))
    max_dist = int(ConfigRepository.CONFIGS.get("phash_max_distance", 10))
    penalty, min_dist, matched = VisionService.evaluate_image_similarity(target_phash, known_hashes)
    is_duplicate = min_dist <= max_dist

    return {
        "success": True,
        "data": {
            "calculated_phash": target_phash,
            "is_duplicate_scam_image": is_duplicate,
            "min_hamming_distance": min_dist,
            "matched_report_id": matched if is_duplicate else None,
            "matched_image_url": None,
            "penalty_score": penalty if is_duplicate else 0.0,
        },
        "message": "So khớp ảnh thành công",
    }


@router.post("/post", summary="Thẩm định toàn diện bài đăng đa kênh (Web deep audit)")
def verify_post(
    payload: VerifyPostRequest,
    user_id: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    service: VerificationService = Depends(get_verification_service),
):
    res = service.verify_post(payload)
    LookupRepository.save(
        entity_type="text",
        entity_value=payload.content,
        credit_score=res.credit_score,
        risk_level=res.risk_level.value,
        penalty_breakdown=res.penalties.model_dump(),
        what_if_scenarios=res.what_if_scenarios,
        channel="WEB",
        user_id=_history_write_owner(user_id, authorization),
        is_whitelisted=res.is_whitelisted,
    )
    return {
        "success": True,
        "data": res.model_dump(),
        "message": "Thẩm định bài đăng đa kênh hoàn tất",
    }


def _token_owner_keys(authorization: str) -> List[str]:
    claims = decode_access_token(authorization[7:].strip()) if authorization.startswith("Bearer ") else None
    return [
        key
        for key in (normalize_user_key((claims or {}).get("phone")), normalize_user_key((claims or {}).get("sub")))
        if key
    ]


def _history_write_owner(user_id: Optional[str], authorization: Optional[str]) -> Optional[str]:
    requested = normalize_user_key(user_id)
    if requested is None:
        return None
    if authorization is None:
        return None if settings.HISTORY_REQUIRE_AUTH else requested
    return requested if requested in _token_owner_keys(authorization) else None


def _history_owner(user_id: Optional[str], authorization: Optional[str]) -> str:
    requested = normalize_user_key(user_id)
    if not authorization:
        if requested is None or settings.HISTORY_REQUIRE_AUTH:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"code": "HISTORY_AUTH_REQUIRED", "message": "Vui lòng đăng nhập để xem lịch sử kiểm chứng"},
            )
        return requested
    own_keys = _token_owner_keys(authorization)
    if not own_keys:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "TOKEN_EXPIRED_OR_INVALID", "message": "Phiên đăng nhập không hợp lệ hoặc đã hết hạn"},
        )
    if requested is None:
        return own_keys[0]
    if requested not in own_keys:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "HISTORY_IDENTITY_MISMATCH", "message": "Không được xem lịch sử kiểm chứng của tài khoản khác"},
        )
    return requested


@router.get("/history", summary="Tra cứu lịch sử các lần kiểm chứng, có tìm theo từ khóa và phân trang (FR-2.8, TC-21)")
def get_lookup_history(
    user_id: Optional[str] = Query(None),
    limit: int = Query(20, ge=1, le=100),
    q: str = Query("", max_length=100),
    cursor: Optional[str] = Query(None, max_length=100),
    authorization: Optional[str] = Depends(optional_active_caller),
):
    owner = _history_owner(user_id, authorization)
    if (q.strip() or cursor) and not authorization:
        # App v1.0.2 reads the latest page without a token; searching and paging never did.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "HISTORY_AUTH_REQUIRED", "message": "Vui lòng đăng nhập để tìm trong lịch sử kiểm chứng"},
        )
    if q.strip() or cursor:
        try:
            records, next_cursor = history_search.search(owner, limit, q, cursor)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_CURSOR", "message": "Vị trí trang không hợp lệ, vui lòng tải lại lịch sử"},
            )
    else:
        records = LookupRepository.list_history(user_id=owner, limit=limit)
        next_cursor = history_search.cursor_after(records[-1]) if len(records) >= limit else None
    return {
        "success": True,
        "data": records,
        "next_cursor": next_cursor,
        "message": "Lấy lịch sử kiểm chứng thành công",
    }


@router.post("/receipt", summary="Kiểm tra biên lai chuyển khoản bất thường (ELA, metadata, pHash, QR & cảnh báo số dư)")
def verify_transfer_receipt(
    image: UploadFile = File(...),
    caption_text: str = Form(""),
    user_id: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    service: VerificationService = Depends(get_verification_service),
):
    raw_bytes = image.file.read(VisionService.MAX_IMAGE_BYTES + 1)
    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail={"code": "EMPTY_RECEIPT_IMAGE", "message": "Tệp ảnh biên lai không được để trống"},
        )
    if len(raw_bytes) > VisionService.MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail={"code": "IMAGE_TOO_LARGE", "message": "Tệp ảnh vượt quá giới hạn 5MB"},
        )

    from backend.app.core.pg_store import SupabasePgStore

    known_hashes = list(set(SupabasePgStore.fetch_approved_phashes()) | set(OutboxSyncService.APPROVED_PHASHES))
    max_dist = int(ConfigRepository.CONFIGS.get("phash_max_distance", 10))
    try:
        forensic = VisionService.inspect_transfer_receipt(
            raw_bytes,
            known_scam_hashes=known_hashes,
            mime_type=image.content_type or "image/png",
            caption_text=caption_text,
            max_phash_distance=max_dist,
        )
    except Exception:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_RECEIPT_IMAGE", "message": "Không thể phân tích tệp ảnh biên lai"},
        )

    account_risk = None
    if forensic.get("extracted_account"):
        acc_res = service.verify_single_entity(
            VerifyEntityRequest(entity_type=EntityType.BANK_ACCOUNT, entity_value=forensic["extracted_account"])
        )
        account_risk = acc_res.model_dump()
        if acc_res.risk_level.value in ("HIGH_RISK", "CRITICAL"):
            forensic["verdict"] = "HIGH_RISK_FORGERY_OR_SCAM"
            forensic["anomaly_score"] = max(float(forensic["anomaly_score"]), 90.0)
            forensic["anomalies"].append(
                f"Tài khoản thụ hưởng {forensic['extracted_account']} nằm trong mạng lưới cảnh báo rủi ro ({acc_res.risk_level.value})"
            )

    text_risk = None
    if forensic.get("ocr_text"):
        txt_res = service.verify_post(VerifyPostRequest(content=forensic["ocr_text"]))
        text_risk = txt_res.model_dump()

    forensic["account_verification"] = account_risk
    forensic["text_verification"] = text_risk

    mapped_risk = (
        "CRITICAL"
        if forensic["verdict"] == "HIGH_RISK_FORGERY_OR_SCAM"
        else ("CAUTION" if forensic["verdict"] == "SUSPICIOUS_ANOMALY" else "SAFE")
    )
    LookupRepository.save(
        entity_type="receipt_image",
        entity_value=forensic["calculated_phash"],
        credit_score=round(max(0.0, 100.0 - float(forensic["anomaly_score"])), 1),
        risk_level=mapped_risk,
        penalty_breakdown={"image_penalty": forensic["anomaly_score"]},
        what_if_scenarios=[forensic["balance_check_warning"]],
        channel="WEB",
        user_id=_history_write_owner(user_id, authorization),
    )
    return {
        "success": True,
        "data": forensic,
        "message": "Kiểm tra dấu hiệu bất thường ảnh biên lai hoàn tất",
    }


@router.post("/audio", summary="Phân tích file ghi âm / voice note hoặc luồng STT cuộc gọi thời gian thực")
async def verify_audio_or_call_stream(
    request: Request,
    audio: Optional[UploadFile] = File(None),
    transcript_text: Optional[str] = Form(None),
    is_realtime_call: bool = Form(False),
    user_id: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    service: VerificationService = Depends(get_verification_service),
):
    if audio is None and transcript_text is None:
        try:
            body = await request.json()
            if isinstance(body, dict):
                transcript_text = body.get("transcript_text")
                is_realtime_call = bool(body.get("is_realtime_call", is_realtime_call))
        except Exception:
            transcript_text = None
    return await run_in_threadpool(
        _analyze_audio, audio, transcript_text, is_realtime_call, user_id, authorization, service
    )


def _analyze_audio(
    audio: Optional[UploadFile],
    transcript_text: Optional[str],
    is_realtime_call: bool,
    user_id: Optional[str],
    authorization: Optional[str],
    service: VerificationService,
) -> Dict[str, Any]:
    raw_audio: Optional[bytes] = None
    filename: Optional[str] = None
    content_type: Optional[str] = None

    if audio is not None:
        raw_audio = audio.file.read(AudioService.MAX_AUDIO_BYTES + 1)
        if not raw_audio:
            raise HTTPException(
                status_code=400,
                detail={"code": "EMPTY_AUDIO", "message": "Tệp âm thanh tải lên đang rỗng"},
            )
        if len(raw_audio) > AudioService.MAX_AUDIO_BYTES:
            raise HTTPException(
                status_code=413,
                detail={"code": "AUDIO_TOO_LARGE", "message": "Tệp âm thanh vượt quá giới hạn 8MB"},
            )
        filename = audio.filename
        content_type = audio.content_type

    if raw_audio is None and not (transcript_text and transcript_text.strip()):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "MISSING_AUDIO_OR_TRANSCRIPT",
                "message": "Vui lòng tải lên tệp ghi âm (audio) hoặc gửi đoạn lời thoại (transcript_text)",
            },
        )

    analysis = AudioService.analyze_audio_or_stream(
        audio_bytes=raw_audio,
        filename=filename,
        content_type=content_type,
        transcript_text=transcript_text,
        is_realtime_call=is_realtime_call,
        verification_service=service,
    )
    ver = analysis["verification"]
    LookupRepository.save(
        entity_type="audio_call" if is_realtime_call else "voice_note",
        entity_value=analysis["transcript"] or filename or "audio_upload",
        credit_score=float(ver["credit_score"]),
        risk_level=str(ver["risk_level"]),
        penalty_breakdown=ver["penalties"],
        what_if_scenarios=ver.get("what_if_scenarios") or [],
        channel="MOBILE" if is_realtime_call else "WEB",
        user_id=_history_write_owner(user_id, authorization),
    )
    return {
        "success": True,
        "data": analysis,
        "message": "Phân tích âm thanh / lời thoại cuộc gọi hoàn tất",
    }


@router.post("/jobs", status_code=status.HTTP_202_ACCEPTED, summary="Đẩy tác vụ phân tích AI/ảnh/ghi âm nặng vào hàng đợi xử lý bất đồng bộ")
def enqueue_verification_job(payload: AsyncVerifyJobRequest):
    t_type = (payload.task_type or "").strip().lower()
    if t_type not in ("post", "url", "receipt_base64", "audio_base64"):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_JOB_TYPE", "message": "Loại tác vụ chỉ nhận post, url, receipt_base64 hoặc audio_base64"},
        )

    def _run_task() -> Dict[str, Any]:
        svc = get_verification_service()
        if t_type == "post":
            if not payload.content or not payload.content.strip():
                raise ValueError("Thiếu nội dung content cho tác vụ post")
            return svc.verify_post(VerifyPostRequest(content=payload.content)).model_dump()
        if t_type == "url":
            if not payload.url or not payload.url.strip():
                raise ValueError("Thiếu đường dẫn url cho tác vụ url")
            return UrlService.inspect_url(payload.url)
        if not payload.file_base64:
            raise ValueError("Thiếu dữ liệu file_base64")
        raw = base64.b64decode(payload.file_base64)
        if t_type == "receipt_base64":
            from backend.app.core.pg_store import SupabasePgStore
            known_hashes = list(set(SupabasePgStore.fetch_approved_phashes()) | set(OutboxSyncService.APPROVED_PHASHES))
            return VisionService.inspect_transfer_receipt(
                raw,
                known_scam_hashes=known_hashes,
                mime_type=payload.mime_type or "image/png",
                caption_text=payload.content or "",
            )
        return AudioService.analyze_audio_or_stream(
            audio_bytes=raw,
            filename=payload.filename or "async_audio.wav",
            content_type=payload.mime_type or "audio/wav",
            transcript_text=payload.content,
            is_realtime_call=payload.is_realtime_call,
            verification_service=svc,
        )

    job = AsyncTaskQueue.submit_job(task_type=t_type, fn=_run_task)
    return {
        "success": True,
        "data": job,
        "message": "Đã tiếp nhận tác vụ phân tích bất đồng bộ",
    }


@router.get("/jobs/{job_id}", summary="Truy vấn trạng thái và kết quả tác vụ phân tích bất đồng bộ")
def get_verification_job_status(job_id: str):
    job = AsyncTaskQueue.get_job(job_id)
    if job is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "JOB_NOT_FOUND", "message": "Không tìm thấy mã tác vụ hoặc tác vụ đã hết hạn lưu trữ"},
        )
    return {
        "success": True,
        "data": job,
        "message": "Lấy trạng thái tác vụ thành công",
    }
