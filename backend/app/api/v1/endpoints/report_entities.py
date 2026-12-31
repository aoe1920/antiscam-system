import re
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

from backend.app.api.v1.endpoints.reports import normalize_and_validate_report_entity
from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.nlp_service import NLPService
from backend.app.services.report_entities import ReportEntity, as_items, entities_of
from backend.app.services.short_link_service import ShortLinkService
from backend.app.services.url_service import UrlService
from backend.app.services.verification_service import VerificationService

MAX_CONFIRMED_ENTITIES = 20


class ReportEntityInput(BaseModel):
    entity_type: str = Field(..., description="phone_number | bank_account | domain | social_profile")
    entity_value: str = Field(..., min_length=1, max_length=2048)


def _normalize(entity_type: str, entity_value: str) -> ReportEntity:
    kind, value = normalize_and_validate_report_entity(entity_type, entity_value)
    return kind, SupabasePgStore._domain_host(value) if kind == "domain" else value


def is_official(entity_type: str, entity_value: str) -> bool:
    if entity_type == "domain":
        return UrlService.is_whitelisted_domain(SupabasePgStore._domain_host(entity_value))
    if entity_type in ("phone_number", "bank_account"):
        digits = re.sub(r"[\s.\-()]", "", entity_value)
        return re.sub(r"^\+?84(?=\d{9,10}$)", "0", digits) in VerificationService.OFFICIAL_HOTLINES
    return False


def is_shared_link_host(entity_type: str, entity_value: str) -> bool:
    """bit.ly and the like: flagging the host would flag every link that anyone shortened with it."""
    return entity_type == "domain" and SupabasePgStore._domain_host(entity_value) in ShortLinkService.HOSTS


def suggested_entities(report: Dict[str, Any]) -> List[Dict[str, str]]:
    """What else the description names. Nothing here counts until an administrator confirms it."""
    found = NLPService.extract_vietnamese_entities(report.get("description") or "")
    socials = set(found["social_profiles"])
    candidates = (
        [("phone_number", value) for value in found["phone_numbers"]]
        + [("bank_account", value) for value in found["bank_accounts"]]
        + [("domain", value) for value in found["urls"] if value not in socials]
        + [("social_profile", value) for value in found["social_profiles"]]
    )
    main = report["entity_value"]
    suggested: List[ReportEntity] = []
    for entity_type, value in candidates:
        try:
            entity = _normalize(entity_type, value)
        except HTTPException:
            continue
        same_as_main = entity[1] in (main, SupabasePgStore._domain_host(main))
        if not same_as_main and entity not in suggested and not is_official(*entity) and not is_shared_link_host(*entity):
            suggested.append(entity)
    return as_items(suggested[: MAX_CONFIRMED_ENTITIES - 1])


def confirmed_related_entities(
    report: Dict[str, Any], requested: Optional[List[ReportEntityInput]]
) -> List[ReportEntity]:
    """The entities to flag besides the main one. Leaving the list out keeps what was confirmed before."""
    main = (report["entity_type"], report["entity_value"])
    if is_official(*main):
        raise _official(main[1])
    if is_shared_link_host(*main):
        raise _shared(main[1])
    if requested is None:
        return entities_of(report)[1:]

    main_key = _key(main)
    entities: List[ReportEntity] = []
    for item in requested:
        if (item.entity_type, item.entity_value) == main:
            entity = main_key
        elif is_official(item.entity_type.strip().lower(), item.entity_value):
            raise _official(item.entity_value)
        else:
            entity = _normalize(item.entity_type, item.entity_value)
            if is_shared_link_host(*entity):
                raise _shared(entity[1])
        if entity not in entities:
            entities.append(entity)
    if main_key not in entities:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "MAIN_ENTITY_REQUIRED",
                "message": "Danh sách xác nhận phải có đối tượng chính của tố cáo. Nếu đối tượng chính không đúng, hãy từ chối tố cáo.",
            },
        )
    return [entity for entity in entities if entity != main_key]


def _key(entity: ReportEntity) -> ReportEntity:
    return entity[0], SupabasePgStore._domain_host(entity[1]) if entity[0] == "domain" else entity[1]


def _official(value: str) -> HTTPException:
    return HTTPException(
        status_code=400,
        detail={
            "code": "OFFICIAL_ENTITY",
            "message": f"{value.strip()[:100]} thuộc danh bạ chính thức nên không thể xác nhận là đối tượng lừa đảo.",
        },
    )


def _shared(value: str) -> HTTPException:
    return HTTPException(
        status_code=400,
        detail={
            "code": "SHARED_DOMAIN",
            "message": f"{value.strip()[:100]} là dịch vụ rút gọn link nhiều người dùng chung nên không thể gắn nhãn lừa đảo. Hãy tố cáo trang mà link đó dẫn tới.",
        },
    )
