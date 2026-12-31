from typing import Any, Dict, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from backend.app.api.v1.endpoints.disputes import DISPUTE_STORE
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.core.audit import mask_phone, signed_in_admin
from backend.app.core.pg_admin import SchemaOutdated
from backend.app.core.pg_store import SupabasePgStore
from backend.app.services import receipt_match_service, user_directory
from backend.app.services.dispute_service import DOCUMENTS
from backend.app.services.repositories import AuditRepository
from backend.app.services.storage_service import DocumentStoreError, PrivateDocumentStore

router = APIRouter(prefix="/admin", tags=["Administration"], dependencies=[Depends(signed_in_admin)])


def _refuse(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


@router.get("/disputes/{dispute_id}/documents", summary="Đường dẫn tạm để xem ảnh giấy tờ của một hồ sơ khiếu nại")
def open_dispute_documents(dispute_id: str, request: Request) -> Dict[str, Any]:
    dispute = SupabasePgStore.get_dispute_by_id(dispute_id) or next(
        (d for d in list(DISPUTE_STORE) if d["dispute_id"] == dispute_id), None
    )
    if dispute is None:
        raise _refuse(404, "DISPUTE_NOT_FOUND", "Không tìm thấy hồ sơ khiếu nại")
    try:
        links = [
            {"kind": kind, "url": PrivateDocumentStore.link(dispute[column])}
            for kind, column in DOCUMENTS.items()
            if PrivateDocumentStore.owns(dispute.get(column))
        ]
    except DocumentStoreError:
        raise _refuse(503, "DOCUMENT_UNAVAILABLE", "Chưa mở được ảnh giấy tờ. Thử lại sau ít phút.")
    for link in links:
        if link["url"].startswith("/"):
            link["url"] = str(request.base_url).rstrip("/") + link["url"]
    if links:
        AuditRepository.record(
            action="VIEW_DISPUTE_DOCUMENTS",
            target_table="disputes",
            target_id=dispute_id,
            new_values={"documents": [link["kind"] for link in links]},
        )
    return {
        "success": True,
        "data": {"documents": links, "expires_in": PrivateDocumentStore.LINK_TTL_SEC},
        "message": "Đã tạo đường dẫn xem tạm" if links else "Hồ sơ không còn ảnh giấy tờ",
    }


@router.get("/users", summary="Danh sách người dùng: tìm theo tên hoặc số điện thoại, lọc trạng thái, phân trang (FR-5.6)")
def list_users(
    q: str = Query("", max_length=100),
    status: Literal["", "active", "suspended", "banned"] = Query(""),
    page: int = Query(1, ge=1, le=100_000),
    page_size: int = Query(20, ge=1, le=50),
    claims: Dict[str, Any] = Depends(signed_in_admin),
):
    rows, total = user_directory.search_users(q, status, page, page_size, me=str(claims.get("phone") or ""))
    return {
        "success": True,
        "data": {"items": rows, "total": total, "page": page, "page_size": page_size},
        "message": "Lấy danh sách người dùng thành công",
    }


@router.get("/users/{user_id}/phone", summary="Xem đầy đủ số điện thoại của một người dùng (có ghi nhật ký)")
def show_user_phone(user_id: str):
    phone = user_directory.phone_of(user_id)
    if phone is None:
        raise _refuse(404, "USER_NOT_FOUND", "Không tìm thấy tài khoản người dùng")
    AuditRepository.record(
        action="VIEW_USER_PHONE",
        target_table="users",
        target_id=user_id,
        new_values={"account": mask_phone(phone)},
    )
    return {"success": True, "data": {"user_id": user_id, "phone": phone}, "message": "Đã mở số điện thoại"}


def _report(report_id: str) -> Dict[str, Any]:
    report = SupabasePgStore.get_report_by_id(report_id) or next(
        (r for r in list(REPORT_STORE) if r["report_id"] == report_id), None
    )
    if report is None:
        raise _refuse(404, "REPORT_NOT_FOUND", "Không tìm thấy báo cáo")
    return report


def _needs_update() -> HTTPException:
    return _refuse(
        503,
        "DATABASE_UPDATE_REQUIRED",
        "Chưa dùng được phần đối chiếu biên lai vì cơ sở dữ liệu chưa được cập nhật. Hãy báo người quản lý máy chủ.",
    )


@router.get("/reports/{report_id}/receipt-check", summary="Kết quả đối chiếu biên lai đã lưu của một tố cáo")
def saved_receipt_check(report_id: str):
    report = _report(report_id)
    try:
        reading = receipt_match_service.saved_reading(report["report_id"])
    except SchemaOutdated:
        raise _needs_update()
    return {
        "success": True,
        "data": {**receipt_match_service.compare(report, reading), "saved": reading is not None},
        "message": "Lấy kết quả đối chiếu thành công",
    }


@router.post("/reports/{report_id}/receipt-check", summary="Đọc số tài khoản trên biên lai và so với số bị tố cáo (chỉ để tham khảo)")
def run_receipt_check(report_id: str, again: bool = Query(False, description="Đọc lại ảnh dù đã có kết quả")):
    report = _report(report_id)
    try:
        data = receipt_match_service.check(report, again=again)
    except SchemaOutdated:
        raise _needs_update()
    except receipt_match_service.ReceiptMissing:
        raise _refuse(404, "RECEIPT_NOT_FOUND", "Không mở được ảnh chứng từ của tố cáo này")
    return {"success": True, "data": data, "message": "Đã đối chiếu biên lai"}
