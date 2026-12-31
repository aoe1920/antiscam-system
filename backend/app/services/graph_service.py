from dataclasses import astuple, dataclass
from typing import Any, Dict, List, Optional, Tuple

from backend.app.core.config import settings
from backend.app.core.database import is_neo4j_configured
from backend.app.core.runtime_infra import HotLookupCache


@dataclass(frozen=True)
class GraphRisk:
    penalty: float = 0.0
    depth: int = 0
    reason: Optional[str] = None
    path: Optional[Dict[str, Any]] = None
    links_checked: bool = True
    report_count: Optional[int] = None


class GraphService:
    OFFLINE_REGISTRY: Dict[str, Dict[str, Any]] = {}

    # A step is one link. The entity named in an approved report is 1 step from it, an entity linked
    # to that one is 2 steps away, and so on. Beyond 3 steps the graph says nothing about an entity.
    DEPTH_PENALTY = {1: 100.0, 2: 80.0, 3: 50.0}

    TARGET_RELATIONS = "TARGETS_ACCOUNT|TARGETS_PHONE|TARGETS_PROFILE|TARGETS_DOMAIN"
    RISK_RELATIONS = f"{TARGET_RELATIONS}|CONTAINS_IMAGE|USES_ACCOUNT|USES_PHONE|USED_TO_RECEIVE|SHARED_CONTACT|MONEY_FLOW"
    # Two entities reported by the same person are not related, and only approved reports count.
    TRUSTED_NODES = "all(n IN nodes(path) WHERE NOT n:Reporter AND (NOT n:ScamReport OR n.status = 'APPROVED'))"

    CYPHER_SHORTEST_PATH = f"""
        MATCH (target)
        WHERE (target:PhoneNumber OR target:BankAccount OR target:SocialProfile OR target:Domain)
          AND (target.value = $value OR target.account_number = $value OR target.phone = $value)
        OPTIONAL MATCH path = shortestPath((target)-[:{RISK_RELATIONS}*1..3]-(scam:ScamReport {{status: 'APPROVED'}}))
        WHERE {TRUSTED_NODES}
        RETURN length(path) AS depth, scam.title AS reason,
               [n IN nodes(path) | {{
                   type: labels(n)[0],
                   value: coalesce(n.value, n.phone, n.account_number),
                   incident_type: n.incident_type
               }}] AS nodes,
               [r IN relationships(path) | type(r)] AS relations,
               size([(target)-[:{TARGET_RELATIONS}]-(report:ScamReport {{status: 'APPROVED'}}) | 1]) AS report_count
        ORDER BY depth
        LIMIT 1
    """

    NODE_TYPES = {
        "PhoneNumber": "phone_number",
        "BankAccount": "bank_account",
        "Domain": "domain",
        "SocialProfile": "social_profile",
        "ImageHash": "image",
        "ScamReport": "report",
    }
    RELATION_LABELS = {
        "CONTAINS_IMAGE": "Dùng ảnh này",
        "USES_ACCOUNT": "Dùng chung tài khoản",
        "USES_PHONE": "Dùng chung số điện thoại",
        "USED_TO_RECEIVE": "Dùng để nhận tiền",
        "SHARED_CONTACT": "Chung thông tin liên hệ",
        "MONEY_FLOW": "Có chuyển tiền qua lại",
    }
    INCIDENT_LABELS = {
        "DEPOSIT_SCAM": "Lừa cọc",
        "TASK_SCAM": "Việc nhẹ lương cao",
        "AUTHORITY_IMPERSONATION": "Mạo danh cơ quan",
        "PHISHING": "Đường dẫn giả",
    }

    def __init__(self, neo4j_driver: Optional[Any] = None):
        self.driver = neo4j_driver

    @classmethod
    def register_offline(cls, entity_value: str, depth: int, reason: str) -> None:
        cls.OFFLINE_REGISTRY[entity_value] = {
            "depth": depth,
            "penalty": cls.DEPTH_PENALTY.get(depth, 0.0),
            "reason": reason,
        }
        HotLookupCache.invalidate(f"graph_risk:{entity_value}", f"pg_blacklist:{entity_value}")

    @classmethod
    def unregister_offline(cls, entity_value: str) -> None:
        cls.OFFLINE_REGISTRY.pop(entity_value, None)
        HotLookupCache.invalidate(f"graph_risk:{entity_value}", f"pg_blacklist:{entity_value}")

    @classmethod
    def _relation_label(cls, relation: str) -> str:
        return cls.RELATION_LABELS.get(relation, "Bị nêu trong tố cáo")

    @classmethod
    def build_path(cls, nodes: List[Dict[str, Any]], relations: List[str]) -> Optional[Dict[str, Any]]:
        """What a caller may see of a path: no report code, description or reporter."""
        if len(nodes) != len(relations) + 1 or any(node["type"] not in cls.NODE_TYPES for node in nodes):
            return None
        shown = []
        for index, node in enumerate(nodes):
            kind = cls.NODE_TYPES[node["type"]]
            incident = node.get("incident_type") if kind == "report" else None
            if kind == "report":
                label = "Tố cáo đã duyệt"
            else:
                label = "Ảnh bằng chứng giống nhau" if kind == "image" else str(node["value"])
            shown.append(
                {
                    "id": f"n{index}",
                    "type": kind,
                    "label": label,
                    "incident_type": incident,
                    "incident_label": cls.INCIDENT_LABELS.get(incident) if incident else None,
                }
            )
        return {
            "steps": len(relations),
            "nodes": shown,
            "edges": [
                {"source": f"n{index}", "target": f"n{index + 1}", "label": cls._relation_label(relation)}
                for index, relation in enumerate(relations)
            ],
        }

    def query_entity_risk(self, entity_value: str) -> Tuple[float, int, Optional[str]]:
        risk = self.trace(entity_value)
        return risk.penalty, risk.depth, risk.reason

    def trace(self, entity_value: str) -> GraphRisk:
        if not entity_value:
            return GraphRisk()

        value = entity_value.strip()
        entry = self.OFFLINE_REGISTRY.get(value)
        if entry is not None:
            return GraphRisk(
                entry["penalty"], entry["depth"], entry["reason"], entry.get("path"), True, entry.get("report_count")
            )

        cache_key = f"graph_risk:{value}"
        hit, cached = HotLookupCache.get(cache_key)
        if hit and isinstance(cached, list) and len(cached) in (3, 6):
            return GraphRisk(float(cached[0]), int(cached[1]), *cached[2:])

        graph_answered = self.driver is not None or not is_neo4j_configured()
        if self.driver is not None:
            try:
                database = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
                with self.driver.session(**database) as session:
                    record = session.run(self.CYPHER_SHORTEST_PATH, value=value).single()
                if record is not None and record["depth"] is not None:
                    depth = int(record["depth"])
                    return self._remember(
                        cache_key,
                        GraphRisk(
                            self.DEPTH_PENALTY.get(depth, 0.0),
                            depth,
                            record["reason"] or "Liên kết với báo cáo vi phạm đã xác minh",
                            self.build_path(record.get("nodes") or [], record.get("relations") or []),
                            True,
                            record.get("report_count"),
                        ),
                    )
            except Exception:
                graph_answered = False

        from backend.app.core.pg_store import SupabasePgStore
        try:
            pg_reason = SupabasePgStore.find_blacklisted_entity(value)
        except Exception:
            return GraphRisk(links_checked=graph_answered)
        if pg_reason:
            from backend.app.core.report_entity_store import ReportEntityStore
            count = ReportEntityStore.count_approved(value)
            return self._remember(cache_key, GraphRisk(100.0, 1, pg_reason, None, graph_answered, count))
        if graph_answered:
            HotLookupCache.set(cache_key, [0.0, 0, None], ttl_sec=120)
        return GraphRisk(links_checked=graph_answered)

    @staticmethod
    def _remember(cache_key: str, risk: GraphRisk) -> GraphRisk:
        HotLookupCache.set(cache_key, list(astuple(risk)), ttl_sec=120)
        return risk
