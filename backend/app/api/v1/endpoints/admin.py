from datetime import datetime, timezone
from functools import wraps
from typing import Any, Callable, Dict, List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field

from backend.app.core import area
from backend.app.core.account_status import USER_STORE, parse_suspended_until, remember_account
from backend.app.core.audit import mask_phone, set_actor
from backend.app.core.config import settings
from backend.app.core.security import require_admin_token
from backend.app.api.v1.endpoints.disputes import DISPUTE_STORE
from backend.app.api.v1.endpoints.report_entities import ReportEntityInput, confirmed_related_entities
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.api.v1.endpoints.sos import REGIONAL_ALERTS
from backend.app.core.database import get_neo4j_driver
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.report_entity_store import RelatedEntitiesUnavailable
from backend.app.core.runtime_infra import AsyncTaskQueue
from backend.app.services.dispute_service import admin_view
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.repositories import (
    AuditRepository,
    BankRepository,
    ConfigRepository,
    OutboxSyncService,
)
from backend.app.services.report_entities import as_items, entities_of
from backend.app.services.reputation_service import ReputationService
from backend.app.services.threat_feed_service import ThreatFeedSyncService
from backend.app.services.user_directory import phone_of

def require_admin_role(authorization: Optional[str] = Header(None)) -> Optional[Dict[str, Any]]:
    if not authorization and settings.APP_ENV.lower() != "production":
        return None
    return require_admin_token(authorization)


async def remember_admin(claims: Optional[Dict[str, Any]] = Depends(require_admin_role)) -> None:
    set_actor(claims)


def _one_decision_at_a_time(endpoint: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(endpoint)
    def run(*args: Any, **kwargs: Any) -> Any:
        with OutboxSyncService.DECISION_LOCK:
            return endpoint(*args, **kwargs)

    return run


router = APIRouter(prefix="/admin", tags=["Administration"], dependencies=[Depends(remember_admin)])


class ModerateReportRequest(BaseModel):
    decision: str = Field(..., description="APPROVED | REJECTED")
    reviewer_note: str = Field("", max_length=500)
    lat: Optional[float] = None
    lng: Optional[float] = None
    remove_location: bool = False
    community_group: Optional[str] = None
    simulate_sync_failure: bool = False
    confirmed_entities: Optional[List[ReportEntityInput]] = Field(
        None,
        max_length=20,
        description="Đối tượng quản trị xác nhận, gồm cả đối tượng chính. Bỏ trống thì chỉ dùng đối tượng chính",
    )


class ResolveDisputeRequest(BaseModel):
    decision: str = Field(..., description="ACCEPTED | REJECTED")
    resolution_note: str = Field("", max_length=500)


class BankUpsertRequest(BaseModel):
    bin: str = Field(..., min_length=4, max_length=10)
    code: str = Field(..., min_length=2, max_length=20)
    short_name: str = Field(..., min_length=2, max_length=50)
    name: str = Field(..., min_length=3, max_length=200)
    account_no_regex: str = Field(r"^[0-9]{6,19}$")
    is_napas_supported: bool = True
    is_active: bool = True
    logo_url: Optional[str] = Field(None, max_length=500, description="Bỏ trống trường này để giữ logo cũ, gửi chuỗi rỗng để xóa")


class UserStatusUpdateRequest(BaseModel):
    status: str = Field(..., description="active | suspended | banned")
    suspended_until: Optional[str] = None
    reason: str = Field("", max_length=300)


class ThreatFeedSyncRequest(BaseModel):
    limit_per_source: int = Field(150, ge=1, le=1000)
    dry_run: bool = False


@router.post("/reports/{report_id}/moderate", summary="Kiểm duyệt báo cáo, đồng bộ Neo4j Outbox & phát sóng 3 km (TC-28)")
@_one_decision_at_a_time
def moderate_report(report_id: str, payload: ModerateReportRequest):
    decision = payload.decision.upper()
    if decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_DECISION", "message": "Quyết định chỉ nhận APPROVED hoặc REJECTED"},
        )

    not_found = HTTPException(
        status_code=404,
        detail={"code": "REPORT_NOT_FOUND", "message": "Không tìm thấy báo cáo cần duyệt"},
    )
    remembered = next((r for r in REPORT_STORE if r["report_id"] == report_id), None)
    report = remembered or SupabasePgStore.get_report_by_id(report_id)
    if report is None:
        raise not_found

    approved = decision == "APPROVED"
    named_before = entities_of(report)
    related = confirmed_related_entities(report, payload.confirmed_entities) if approved else []
    location = area.moderated_location(report, payload.lat, payload.lng, payload.remove_location)
    lat, lng = location or (None, None)
    alert_title = area.alert_title(report) if approved and location else None
    # Saved before anything else changes: a decision that is not stored must not turn a number red.
    try:
        saved = SupabasePgStore.update_report_moderation(
            report_id=report_id,
            decision=decision,
            sync_status="PENDING" if approved else "SYNCED",
            reviewer_note=payload.reviewer_note,
            lat=lat,
            lng=lng,
            community_group=payload.community_group,
            alert_title=alert_title,
            related_entities=related,
        )
    except RelatedEntitiesUnavailable:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "RELATED_ENTITIES_NOT_READY",
                "message": "Máy chủ chưa lưu được nhiều đối tượng cho một tố cáo. Hãy duyệt với riêng đối tượng chính, hoặc báo người vận hành chạy tệp 03-report-entities.sql.",
            },
        )
    if saved is False:
        raise not_found
    if remembered is None:
        REPORT_STORE.insert(0, report)

    old_snapshot = {"status": report.get("status"), "sync_status": report.get("sync_status")}
    now_iso = datetime.now(timezone.utc).isoformat()
    report["status"] = decision
    report["reviewer_note"] = payload.reviewer_note
    report["reviewed_at"] = now_iso
    report["lat"], report["lng"] = lat, lng

    broadcast_alert = None
    REGIONAL_ALERTS[:] = [a for a in REGIONAL_ALERTS if a["id"] != report_id]
    if approved:
        if related or "related_entities" in report:
            report["related_entities"] = as_items(related)
        named = entities_of(report)
        sync_status = OutboxSyncService.sync_approved_report(
            report,
            neo4j_driver=get_neo4j_driver(),
            simulate_failure=payload.simulate_sync_failure,
            dropped=[entity for entity in named_before if entity not in named],
        )
        if alert_title:
            public_lat, public_lng = area.public_point(lat, lng)
            broadcast_alert = {
                "id": report_id,
                "title": alert_title,
                "lat": public_lat,
                "lng": public_lng,
                "community_group": payload.community_group,
                "reported_at": now_iso,
                "risk_level": "CRITICAL",
            }
            REGIONAL_ALERTS.insert(0, broadcast_alert)
            if old_snapshot["status"] != "APPROVED":
                AsyncTaskQueue.fire_and_forget(
                    FcmAdapter.send_area_alert, area.push_payload(broadcast_alert, report.get("incident_type"))
                )
    else:
        sync_status = "SKIPPED"
        report["sync_status"] = "SYNCED"
        OutboxSyncService.OUTBOX_QUEUE.pop(report_id, None)
    ReputationService.record_moderation_outcome(report.get("reporter_id"), decision)

    AuditRepository.record(
        action="MODERATE_REPORT",
        target_table="scam_reports",
        target_id=report_id,
        old_values=old_snapshot,
        new_values={"status": decision, "sync_status": sync_status, "note": payload.reviewer_note},
    )
    return {
        "success": True,
        "data": {
            "report_id": report_id,
            "status": decision,
            "sync_status": sync_status,
            "area_alert": broadcast_alert,
            "confirmed_entities": as_items(entities_of(report)) if approved else [],
        },
        "message": "Đã cập nhật kết quả kiểm duyệt báo cáo",
    }


@router.post("/outbox/retry", summary="Đồng bộ lại các bản ghi Outbox lỗi sang Neo4j bằng MERGE (TC-29)")
@_one_decision_at_a_time
def retry_outbox(
    force_all: bool = Query(False, description="Đồng bộ bù mọi báo cáo đã duyệt và khiếu nại đã chấp nhận, kể cả bản ghi SYNCED"),
):
    result = OutboxSyncService.retry_failed(neo4j_driver=get_neo4j_driver(), force_all=force_all)
    synced = {(item["type"], item["id"]): item["sync_status"] for item in result["items"]}
    for dispute in list(DISPUTE_STORE):
        if dispute["status"] == "ACCEPTED":
            dispute["sync_status"] = synced.get(("DISPUTE_ACCEPTED", dispute["report_id"]), dispute["sync_status"])

    failed = result["failed_count"]
    AuditRepository.record(
        action="RETRY_OUTBOX",
        target_table="scam_reports",
        target_id="outbox",
        new_values={
            "force_all": force_all,
            "retried": result["retried_count"],
            "synced": result["synced_count"],
            "failed": failed,
        },
    )
    return {
        "success": failed == 0,
        "data": result,
        "message": (
            f"Còn {failed} bản ghi chưa ghi được sang Neo4j, vui lòng thử lại sau ít phút"
            if failed
            else "Đã thực thi đồng bộ lại hàng đợi Outbox sang Neo4j"
        ),
    }


@router.post("/disputes/{dispute_id}/resolve", summary="Xử lý khiếu nại chính chủ & gỡ nhãn cảnh báo (FR-5.3, TC-30)")
@_one_decision_at_a_time
def resolve_dispute(dispute_id: str, payload: ResolveDisputeRequest):
    decision = payload.decision.upper()
    if decision not in ("ACCEPTED", "REJECTED"):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_DECISION", "message": "Quyết định chỉ nhận ACCEPTED hoặc REJECTED"},
        )

    not_found = HTTPException(
        status_code=404,
        detail={"code": "DISPUTE_NOT_FOUND", "message": "Không tìm thấy hồ sơ khiếu nại"},
    )
    remembered = next((d for d in DISPUTE_STORE if d["dispute_id"] == dispute_id), None)
    dispute = remembered or SupabasePgStore.get_dispute_by_id(dispute_id)
    if dispute is None:
        raise not_found
    report = next((r for r in REPORT_STORE if r["report_id"] == dispute["report_id"]), None)
    if report is None:
        report = SupabasePgStore.get_report_by_id(dispute["report_id"])
    clears_report = decision == "ACCEPTED" and report is not None

    saved = SupabasePgStore.resolve_dispute(
        dispute_id=dispute_id,
        decision=decision,
        sync_status="PENDING" if clears_report else "SYNCED",
        resolution_note=payload.resolution_note,
    )
    if saved is False:
        raise not_found
    if remembered is None:
        DISPUTE_STORE.insert(0, dispute)

    old_status = dispute["status"]
    dispute["status"] = decision
    dispute["resolution_note"] = payload.resolution_note
    dispute["resolved_at"] = datetime.now(timezone.utc).isoformat()
    if clears_report:
        report["status"] = "DISPUTED"
        dispute["sync_status"] = OutboxSyncService.sync_accepted_dispute(
            report, neo4j_driver=get_neo4j_driver()
        )
        REGIONAL_ALERTS[:] = [a for a in REGIONAL_ALERTS if a.get("id") != dispute["report_id"]]
        ReputationService.record_moderation_outcome(report.get("reporter_id"), "DISPUTED")
    else:
        dispute["sync_status"] = "SYNCED"

    AuditRepository.record(
        action="RESOLVE_DISPUTE",
        target_table="disputes",
        target_id=dispute_id,
        old_values={"status": old_status},
        new_values={"status": decision, "sync_status": dispute["sync_status"], "note": payload.resolution_note},
    )
    return {
        "success": True,
        "data": admin_view(dispute),
        "message": "Đã xử lý hồ sơ khiếu nại thành công",
    }


@router.get("/banks", summary="Danh sách ngân hàng Napas & biểu thức nhận diện STK (FR-5.4, TC-31)")
def list_banks(include_inactive: bool = Query(True)):
    return {
        "success": True,
        "data": BankRepository.list_banks(include_inactive=include_inactive),
        "message": "Lấy danh mục ngân hàng thành công",
    }


@router.post("/banks", summary="Thêm mới hoặc cập nhật ngân hàng Napas (FR-5.4, TC-31)")
def upsert_bank(payload: BankUpsertRequest):
    try:
        bank = BankRepository.upsert_bank(payload.model_dump())
    except StoreUnavailable:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_BANK_CONFIG", "message": f"Cấu hình ngân hàng không hợp lệ: {exc}"},
        )
    return {"success": True, "data": bank, "message": "Đã lưu thông tin ngân hàng"}


@router.put("/banks/{bank_bin}", summary="Cập nhật hoặc ngừng kích hoạt ngân hàng theo mã BIN (TC-31)")
def update_bank(bank_bin: str, payload: BankUpsertRequest):
    data = payload.model_dump()
    data["bin"] = bank_bin
    try:
        bank = BankRepository.upsert_bank(data)
    except StoreUnavailable:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_BANK_CONFIG", "message": str(exc)},
        )
    return {"success": True, "data": bank, "message": "Đã cập nhật ngân hàng"}


@router.get("/configs", summary="Xem cấu hình trọng số rủi ro & ngưỡng phân tầng (FR-5.5)")
def get_configs():
    return {"success": True, "data": ConfigRepository.get_all(), "message": "Lấy cấu hình hệ thống thành công"}


@router.put("/configs", summary="Hiệu chỉnh trọng số rủi ro (tổng = 1.00) & lưu nhật ký kiểm toán (FR-5.5, TC-32)")
def update_configs(updates: Dict[str, Any]):
    try:
        updated = ConfigRepository.update_configs(updates)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_SYSTEM_CONFIGS", "message": str(exc)},
        )
    return {"success": True, "data": updated, "message": "Đã cập nhật tham số hệ thống"}


@router.post("/users/{phone}/status", summary="Khóa tạm / khóa vĩnh viễn tài khoản vi phạm & ghi kiểm toán (FR-5.6, TC-33)")
def update_user_status(
    phone: str,
    payload: UserStatusUpdateRequest,
    claims: Optional[Dict[str, Any]] = Depends(require_admin_role),
):
    shown = phone
    if phone not in USER_STORE:
        # The user list only knows account ids: phone numbers there are masked.
        found = phone_of(phone)
        if found:
            phone, shown = found, mask_phone(found)
    new_status = payload.status.lower()
    if new_status not in ("active", "suspended", "banned"):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_USER_STATUS", "message": "Trạng thái chỉ nhận active, suspended hoặc banned"},
        )
    if new_status != "active" and claims and str(claims.get("phone") or "") == phone:
        raise HTTPException(
            status_code=400,
            detail={"code": "CANNOT_LOCK_SELF", "message": "Bạn không thể tự khóa tài khoản của chính mình"},
        )
    suspended_until = None
    if payload.suspended_until:
        try:
            until = parse_suspended_until(payload.suspended_until)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "INVALID_SUSPENDED_UNTIL",
                    "message": "Hạn khóa phải là thời điểm ISO 8601, ví dụ 2027-01-31T18:00:00+07:00",
                },
            )
        if new_status == "suspended":
            suspended_until = until.isoformat()
    not_found = HTTPException(
        status_code=404,
        detail={"code": "USER_NOT_FOUND", "message": "Không tìm thấy tài khoản người dùng"},
    )
    user = USER_STORE.get(phone) or SupabasePgStore.get_user_by_phone(phone, strict=True)
    if not user:
        raise not_found

    old_values = {"status": user.get("status", "active"), "suspended_until": user.get("suspended_until")}
    saved = SupabasePgStore.update_user_status(phone=phone, status=new_status, suspended_until=suspended_until)
    if saved is None and SupabasePgStore.is_enabled():
        raise not_found
    user["status"] = new_status
    user["suspended_until"] = suspended_until
    USER_STORE[phone] = user
    remember_account(phone, saved or user)
    new_values = {
        "status": new_status,
        "suspended_until": suspended_until,
        "reason": payload.reason,
        "account": mask_phone(phone),
    }

    audit = AuditRepository.record(
        action="UPDATE_USER_STATUS",
        target_table="users",
        target_id=user["user_id"],
        old_values=old_values,
        new_values=new_values,
    )
    return {
        "success": True,
        "data": {"phone": shown, "status": new_status, "suspended_until": suspended_until, "audit_id": audit["id"]},
        "message": "Đã cập nhật trạng thái tài khoản người dùng",
    }


@router.get("/audit-logs", summary="Truy vấn nhật ký kiểm toán quản trị (FR-5.5, FR-5.6)")
def get_audit_logs(limit: int = Query(50, ge=1, le=200)):
    return {
        "success": True,
        "data": AuditRepository.list_logs(limit=limit),
        "message": "Lấy nhật ký kiểm toán thành công",
    }


@router.post("/threat-feeds/sync", summary="Đồng bộ tự động tên miền độc hại mới từ OpenPhish, URLhaus và NCSC vào Supabase + Neo4j")
def trigger_threat_feed_sync(payload: Optional[ThreatFeedSyncRequest] = None):
    req = payload or ThreatFeedSyncRequest()
    summary = ThreatFeedSyncService.run_sync(
        limit_per_source=req.limit_per_source,
        dry_run=req.dry_run,
    )
    AuditRepository.record(
        action="SYNC_THREAT_FEEDS",
        target_table="malicious_domains",
        target_id="daily_threat_pipeline",
        old_values={},
        new_values={
            "dry_run": req.dry_run,
            "unique_domains_prepared": summary["unique_domains_prepared"],
            "postgres_synced": summary["postgres_synced"],
            "neo4j_synced": summary["neo4j_synced"],
        },
    )
    return {
        "success": True,
        "data": summary,
        "message": "Đồng bộ nguồn dữ liệu đe dọa hoàn tất",
    }


@router.get("/threat-feeds/status", summary="Xem kết quả lần đồng bộ nguồn dữ liệu đe dọa gần nhất")
async def get_threat_feed_status():
    return {
        "success": True,
        "data": ThreatFeedSyncService.LAST_SYNC_SUMMARY or {"status": "NO_RECENT_SYNC_IN_PROCESS"},
        "message": "Lấy trạng thái đồng bộ dữ liệu đe dọa thành công",
    }


@router.get("/infra/metrics", summary="Giám sát hiệu năng Hot Cache (<100ms), Connection Pool và hàng đợi tác vụ bất đồng bộ")
async def get_runtime_infra_metrics():
    from backend.app.core.runtime_infra import AsyncTaskQueue, HotLookupCache, PgConnectionPool, RateLimitGuard

    return {
        "success": True,
        "data": {
            "hot_cache": HotLookupCache.stats(),
            "pg_pool": PgConnectionPool.stats(),
            "async_queue": AsyncTaskQueue.stats(),
            "rate_limiter": RateLimitGuard.stats(),
        },
        "message": "Lấy chỉ số vận hành hạ tầng thành công",
    }
