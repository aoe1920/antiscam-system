import hashlib
import hmac
from typing import Any, Dict, List, Optional, Tuple

from backend.app.core.config import settings

ReportEntity = Tuple[str, str]


def entities_of(report: Dict[str, Any]) -> List[ReportEntity]:
    """Every entity an approved report names: the main one first, then those an administrator confirmed."""
    named = [(report["entity_type"], report["entity_value"])]
    named += [(item["entity_type"], item["entity_value"]) for item in report.get("related_entities") or []]
    return list(dict.fromkeys(named))


def reporter_hash(report: Dict[str, Any]) -> Optional[str]:
    """The same person gives the same code, and the code cannot be turned back without the server key."""
    if report.get("reporter_hash"):
        return report["reporter_hash"]
    reporter = str(report.get("reporter_id") or "").strip()
    if not reporter or reporter.startswith("anon:"):
        return None
    from backend.app.services.repositories import normalize_user_key
    message = f"reporter:{normalize_user_key(reporter)}".encode("utf-8")
    return hmac.new(settings.EFFECTIVE_SECRET_KEY.encode("utf-8"), message, hashlib.sha256).hexdigest()


def as_items(entities: List[ReportEntity]) -> List[Dict[str, str]]:
    return [{"entity_type": entity_type, "entity_value": value} for entity_type, value in entities]
