import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from backend.app.api.v1.endpoints.admin import require_admin_role
from backend.app.core.domain_store import DomainStore
from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.domain_liveness_service import DomainLivenessService
from backend.app.services.official_domains import OfficialDomains
from backend.app.services.repositories import AuditRepository
from backend.app.services.short_link_service import ShortLinkService
from backend.app.services.threat_feed_service import ThreatFeedSyncService
from backend.app.services.url_service import UrlService

router = APIRouter(prefix="/admin", tags=["Administration"], dependencies=[Depends(require_admin_role)])

DOMAIN_RE = re.compile(r"(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})")
SHARED_ENDING_RE = re.compile(r"(?:com|net|org|gov|edu|ac|co|info|biz|name|pro|health|int|io|id)\.[a-z]{2}")


class OfficialDomainCreateRequest(BaseModel):
    domain: str = Field(..., min_length=3, max_length=300)
    note: str = Field("", max_length=200)


class OfficialDomainUpdateRequest(BaseModel):
    is_active: bool
    note: Optional[str] = Field(None, max_length=200)


class DomainCheckRequest(BaseModel):
    limit: int = Field(20, ge=1, le=20)


def _refuse(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def _clean_domain(raw: str) -> str:
    try:
        domain = UrlService.normalize_url(raw)["domain"]
    except ValueError:
        domain = ""
    if not DOMAIN_RE.fullmatch(domain):
        raise _refuse(400, "INVALID_DOMAIN", "Tên miền không hợp lệ. Ví dụ đúng: vietcombank.com.vn")
    return domain


def _require_owned_by_one(domain: str) -> None:
    shared = (
        SHARED_ENDING_RE.fullmatch(domain)
        or domain in ShortLinkService.HOSTS
        or domain in ThreatFeedSyncService.CDN_AND_HOSTING_SKIP
    )
    if shared:
        raise _refuse(
            400,
            "SHARED_DOMAIN",
            "Đây là tên miền nhiều người dùng chung nên không thể coi là trang chính thức. Hãy nhập tên miền riêng của tổ chức.",
        )


def _rows() -> Dict[str, Dict[str, Any]]:
    if not SupabasePgStore.is_enabled():
        return OfficialDomains.rows()
    return {row["domain"]: row for row in DomainStore.list_official()}


def _as_item(domain: str, row: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    return {
        "domain": domain,
        "note": row["note"] if row else "",
        "is_active": row["is_active"] if row else True,
        "built_in": domain in UrlService.BUILT_IN_OFFICIAL,
        "updated_at": row["updated_at"] if row else None,
    }


def _save(domain: str, note: str, is_active: bool, action: str, before: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if SupabasePgStore.is_enabled():
        row = DomainStore.save_official(domain, note, is_active)
    else:
        row = {"domain": domain, "note": note, "is_active": is_active, "updated_at": None}
    OfficialDomains.remember(row)
    AuditRepository.record(
        action=action,
        target_table="official_domains",
        target_id=domain,
        old_values={"domain": domain, "is_active": before["is_active"], "note": before["note"]} if before else {},
        new_values={"domain": domain, "is_active": is_active, "note": note},
    )
    return _as_item(domain, row)


@router.get("/official-domains", summary="Danh sách trang chính thức: có sẵn trong mã và do quản trị viên thêm")
def list_official_domains():
    rows = _rows()
    domains: List[str] = sorted(UrlService.BUILT_IN_OFFICIAL | rows.keys())
    return {
        "success": True,
        "data": [_as_item(domain, rows.get(domain)) for domain in domains],
        "message": "Lấy danh sách trang chính thức thành công",
    }


@router.post("/official-domains", summary="Thêm trang chính thức, có tác dụng trong vòng 1 phút")
def add_official_domain(payload: OfficialDomainCreateRequest):
    domain = _clean_domain(payload.domain)
    _require_owned_by_one(domain)
    known = _rows().get(domain)
    if known["is_active"] if known else domain in UrlService.BUILT_IN_OFFICIAL:
        raise _refuse(409, "DOMAIN_EXISTS", "Tên miền này đã có trong danh sách trang chính thức")
    if SupabasePgStore.is_enabled() and DomainStore.is_reported(domain):
        raise _refuse(
            409,
            "DOMAIN_REPORTED",
            "Tên miền này đang nằm trong danh sách lừa đảo. Hãy xem lại báo cáo và gỡ nhãn trước khi thêm.",
        )
    item = _save(domain, payload.note.strip(), True, "ADD_OFFICIAL_DOMAIN", _as_item(domain, known) if known else None)
    return {"success": True, "data": item, "message": f"Đã thêm {domain} vào danh sách trang chính thức"}


@router.put("/official-domains/{domain}", summary="Bật, tắt hoặc sửa ghi chú một trang chính thức")
def update_official_domain(domain: str, payload: OfficialDomainUpdateRequest):
    domain = _clean_domain(domain)
    known = _rows().get(domain)
    if known is None and domain not in UrlService.BUILT_IN_OFFICIAL:
        raise _refuse(404, "DOMAIN_NOT_FOUND", "Tên miền này không có trong danh sách trang chính thức")
    before = _as_item(domain, known)
    note = before["note"] if payload.note is None else payload.note.strip()
    item = _save(domain, note, payload.is_active, "UPDATE_OFFICIAL_DOMAIN", before)
    return {"success": True, "data": item, "message": f"Đã lưu thay đổi cho {domain}"}


@router.get("/malicious-domains", summary="Tên miền lừa đảo đang bị cảnh báo, kèm tình trạng hoạt động và lần kiểm gần nhất")
def list_malicious_domains(
    keyword: str = Query("", max_length=100),
    live_status: Optional[str] = Query(None, pattern="^(ALIVE|DEAD|UNKNOWN)$"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    items: List[Dict[str, Any]] = []
    total = 0
    if SupabasePgStore.is_enabled():
        items, total = DomainStore.list_malicious(keyword.strip().lower(), live_status, limit, offset)
    return {
        "success": True,
        "data": {"items": items, "total": total},
        "message": "Lấy danh sách tên miền lừa đảo thành công",
    }


@router.post("/malicious-domains/check", summary="Kiểm tra tên miền lừa đảo còn hoạt động không, ưu tiên tên miền lâu chưa kiểm")
def check_malicious_domains(payload: Optional[DomainCheckRequest] = None):
    results: List[Dict[str, Any]] = []
    if SupabasePgStore.is_enabled():
        results = DomainLivenessService.run((payload or DomainCheckRequest()).limit)
        AuditRepository.record(
            action="CHECK_MALICIOUS_DOMAINS",
            target_table="malicious_domains",
            target_id="domain_check",
            new_values={"checked": len(results), "dead": sum(r["live_status"] == "DEAD" for r in results)},
        )
    return {"success": True, "data": results, "message": f"Đã kiểm tra {len(results)} tên miền"}
