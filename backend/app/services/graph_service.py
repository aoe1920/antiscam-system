import os
from typing import Any, Dict, Optional, Tuple

from backend.app.core.config import settings
from backend.app.core.database import is_neo4j_configured
from backend.app.core.runtime_infra import HotLookupCache


class GraphService:
    OFFLINE_REGISTRY: Dict[str, Dict[str, Any]] = {}

    DEPTH_PENALTY = {1: 100.0, 2: 80.0, 3: 50.0}

    CYPHER_SHORTEST_PATH = """
        MATCH (target)
        WHERE (target:PhoneNumber OR target:BankAccount OR target:SocialProfile OR target:Domain)
          AND (target.value = $value OR target.account_number = $value OR target.phone = $value)
        OPTIONAL MATCH path = shortestPath((target)-[:TARGETS_ACCOUNT|TARGETS_PHONE|TARGETS_PROFILE|TARGETS_DOMAIN|CONTAINS_IMAGE|USES_ACCOUNT|USES_PHONE|USED_TO_RECEIVE|SHARED_CONTACT|MONEY_FLOW*1..3]-(scam:ScamReport {status: 'APPROVED'}))
        RETURN length(path) AS depth, scam.title AS reason
        ORDER BY depth
        LIMIT 1
    """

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

    def query_entity_risk(self, entity_value: str) -> Tuple[float, int, Optional[str]]:
        if not entity_value:
            return 0.0, 0, None

        value = entity_value.strip()
        entry = self.OFFLINE_REGISTRY.get(value)
        if entry is not None:
            return entry["penalty"], entry["depth"], entry["reason"]

        cache_key = f"graph_risk:{value}"
        hit, cached = HotLookupCache.get(cache_key)
        if hit and isinstance(cached, list) and len(cached) == 3:
            return float(cached[0]), int(cached[1]), cached[2]

        graph_answered = self.driver is not None or not is_neo4j_configured()
        if self.driver is not None:
            try:
                database = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
                with self.driver.session(**database) as session:
                    record = session.run(self.CYPHER_SHORTEST_PATH, value=value).single()
                if record is not None and record["depth"] is not None:
                    depth = int(record["depth"])
                    reason = record["reason"] or "Liên kết với báo cáo vi phạm đã xác minh"
                    penalty = self.DEPTH_PENALTY.get(depth, 0.0)
                    HotLookupCache.set(cache_key, [penalty, depth, reason], ttl_sec=120)
                    return penalty, depth, reason
            except Exception:
                graph_answered = False

        from backend.app.core.pg_store import SupabasePgStore
        try:
            pg_reason = SupabasePgStore.find_blacklisted_entity(value)
        except Exception:
            return 0.0, 0, None
        if pg_reason:
            HotLookupCache.set(cache_key, [100.0, 1, pg_reason], ttl_sec=120)
            return 100.0, 1, pg_reason
        if graph_answered:
            HotLookupCache.set(cache_key, [0.0, 0, None], ttl_sec=120)
        return 0.0, 0, None
