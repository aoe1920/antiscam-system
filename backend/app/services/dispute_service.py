import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from backend.app.core.config import settings
from backend.app.core.pg_admin import AdminPgStore
from backend.app.services.storage_service import DocumentStoreError, PrivateDocumentStore

DISPUTE_STORE: List[Dict[str, Any]] = []

VIETNAM = timezone(timedelta(hours=7))
DOCUMENTS = {
    "front": "citizen_id_front_url",
    "back": "citizen_id_back_url",
    "bank": "bank_confirmation_url",
}
PURGE_EVERY_SEC = 3600.0

_purge_guard = threading.Lock()
_next_purge = 0.0


def working_deadline(start: datetime, hours: int = 48) -> datetime:
    """Counts the hours of Monday to Friday, Vietnam time."""
    moment, left = start.astimezone(VIETNAM), timedelta(hours=hours)
    while True:
        midnight = (moment + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        if moment.weekday() < 5:
            if moment + left <= midnight:
                return (moment + left).astimezone(timezone.utc)
            left -= midnight - moment
        moment = midnight


def _moment(raw: Any) -> Optional[datetime]:
    try:
        parsed = datetime.fromisoformat(str(raw))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def overdue_hours(dispute: Dict[str, Any], now: Optional[datetime] = None) -> Optional[int]:
    deadline = _moment(dispute.get("deadline_at"))
    if dispute.get("status") != "PROCESSING" or deadline is None:
        return None
    late = (now or datetime.now(timezone.utc)) - deadline
    return int(late.total_seconds() // 3600) if late > timedelta(0) else None


def _documents(dispute: Dict[str, Any]) -> List[str]:
    return [kind for kind, column in DOCUMENTS.items() if PrivateDocumentStore.owns(dispute.get(column))]


def tracking_view(dispute: Dict[str, Any]) -> Dict[str, Any]:
    """Safe to show to anyone who holds the code and the phone number of the request."""
    return {
        **{
            field: dispute.get(field)
            for field in ("dispute_id", "status", "deadline_at", "created_at", "resolved_at", "resolution_note")
        },
        "is_overdue": overdue_hours(dispute) is not None,
    }


def applicant_view(dispute: Dict[str, Any]) -> Dict[str, Any]:
    return {
        **tracking_view(dispute),
        "report_id": dispute.get("report_id"),
        "applicant_name": dispute.get("applicant_name"),
        "applicant_phone": dispute.get("applicant_phone"),
        "reason": dispute.get("reason"),
        "documents": _documents(dispute),
    }


def admin_view(dispute: Dict[str, Any]) -> Dict[str, Any]:
    late = overdue_hours(dispute)
    hidden = ("citizen_id_hash", "applicant_account")
    return {
        **{field: value for field, value in dispute.items() if field not in hidden},
        "documents": _documents(dispute),
        "is_overdue": late is not None,
        "overdue_hours": late,
    }


def waiting_first(disputes: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Open requests by deadline, so the late ones lead; then the settled ones, newest first."""
    never = datetime.max.replace(tzinfo=timezone.utc)
    waiting = [d for d in disputes if d.get("status") == "PROCESSING"]
    settled = [d for d in disputes if d.get("status") != "PROCESSING"]
    waiting.sort(key=lambda d: _moment(d.get("deadline_at")) or never)
    settled.sort(key=lambda d: str(d.get("created_at") or ""), reverse=True)
    return waiting + settled


def purge_old_documents(now: Optional[datetime] = None) -> int:
    """Deletes the photos of requests settled more than KYC_RETENTION_DAYS ago."""
    before = (now or datetime.now(timezone.utc)) - timedelta(days=settings.KYC_RETENTION_DAYS)
    old = AdminPgStore.disputes_with_old_documents(before) + [
        d for d in list(DISPUTE_STORE) if _documents(d) and (_moment(d.get("resolved_at")) or before) < before
    ]
    cleared = 0
    for dispute in old:
        try:
            PrivateDocumentStore.delete([dispute.get(column) for column in DOCUMENTS.values()])
            AdminPgStore.forget_documents(dispute["dispute_id"])
        except Exception:
            continue
        dispute.update(citizen_id_front_url="", citizen_id_back_url="", bank_confirmation_url=None)
        cleared += 1
    return cleared


def purge_old_documents_now_and_then() -> None:
    global _next_purge
    with _purge_guard:
        if time.monotonic() < _next_purge:
            return
        _next_purge = time.monotonic() + PURGE_EVERY_SEC
    purge_old_documents()
