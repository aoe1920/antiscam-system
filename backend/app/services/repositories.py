import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import AsyncTaskQueue, HotLookupCache
from backend.app.services.graph_service import GraphService


class AuditRepository:

    LOGS: List[Dict[str, Any]] = []

    @classmethod
    def record(
        cls,
        action: str,
        target_table: str,
        target_id: str,
        old_values: Optional[Dict[str, Any]] = None,
        new_values: Optional[Dict[str, Any]] = None,
        actor_id: str = "admin",
    ) -> Dict[str, Any]:
        entry = {
            "id": str(uuid.uuid4()),
            "actor_id": actor_id,
            "action": action,
            "target_table": target_table,
            "target_id": target_id,
            "old_values": old_values or {},
            "new_values": new_values or {},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        cls.LOGS.insert(0, entry)
        SupabasePgStore.insert_audit_log(entry)
        return entry

    @classmethod
    def list_logs(cls, limit: int = 50) -> List[Dict[str, Any]]:
        pg_logs = SupabasePgStore.list_audit_logs(limit=limit)
        if pg_logs:
            return pg_logs
        return cls.LOGS[: max(1, min(limit, 200))]


class ConfigRepository:

    CONFIGS: Dict[str, Any] = {
        "w_graph": 0.40,
        "w_payment": 0.25,
        "w_script": 0.20,
        "w_image": 0.15,
        "script_combo_bonus": 8,
        "text_floor_one_tactic": "CAUTION",
        "text_floor_multi_tactic": "HIGH_RISK",
        "threshold_safe": 80.0,
        "threshold_caution": 50.0,
        "threshold_high_risk": 25.0,
        "phash_max_distance": 10,
        "graph_max_hops": 3,
        "broadcast_radius_m": 3000,
        "dispute_deadline_hours": 48,
    }

    @classmethod
    def get_all(cls) -> Dict[str, Any]:
        pg_cfgs = SupabasePgStore.get_system_configs()
        if pg_cfgs:
            cls.CONFIGS.update(pg_cfgs)
        return dict(cls.CONFIGS)

    @classmethod
    def update_configs(cls, updates: Dict[str, Any], actor_id: str = "admin") -> Dict[str, Any]:
        current = cls.get_all()
        candidate = dict(current)
        candidate.update(updates)

        w_sum = (
            float(candidate["w_graph"])
            + float(candidate["w_payment"])
            + float(candidate["w_script"])
            + float(candidate["w_image"])
        )
        if any(float(candidate[k]) < 0.0 for k in ("w_graph", "w_payment", "w_script", "w_image")):
            raise ValueError("Trọng số thành phần không được âm.")
        if abs(w_sum - 1.0) > 1e-6:
            raise ValueError(f"Tổng 4 trọng số phải bằng 1.00 (hiện tại: {w_sum:.4f}).")

        t_safe = float(candidate["threshold_safe"])
        t_caution = float(candidate["threshold_caution"])
        t_high = float(candidate["threshold_high_risk"])
        if not (100.0 >= t_safe > t_caution > t_high > 0.0):
            raise ValueError("Ngưỡng phân tầng phải thỏa mãn 100 >= SAFE > CAUTION > HIGH_RISK > 0.")

        old_snapshot = dict(current)
        cls.CONFIGS = candidate
        SupabasePgStore.upsert_system_configs(updates)
        AuditRepository.record(
            action="UPDATE_SYSTEM_CONFIGS",
            target_table="system_configs",
            target_id="global_scoring_params",
            old_values=old_snapshot,
            new_values=dict(cls.CONFIGS),
            actor_id=actor_id,
        )
        return dict(cls.CONFIGS)


_VN_PHONE_KEY = re.compile(r"(?:\+?84|0)\d{8,10}")


def normalize_user_key(raw: Optional[str]) -> Optional[str]:
    if raw is None:
        return None
    key = str(raw).strip()
    if not key:
        return None
    compact = re.sub(r"[\s.\-()]", "", key)
    if _VN_PHONE_KEY.fullmatch(compact):
        if compact.startswith("+84"):
            return "0" + compact[3:]
        if compact.startswith("84"):
            return "0" + compact[2:]
        return compact
    return key


class LookupRepository:

    HISTORY: List[Dict[str, Any]] = []

    @classmethod
    def save(
        cls,
        entity_type: str,
        entity_value: str,
        credit_score: float,
        risk_level: str,
        penalty_breakdown: Dict[str, Any],
        what_if_scenarios: Optional[List[str]] = None,
        channel: str = "API",
        user_id: Optional[str] = None,
        is_whitelisted: Optional[bool] = None,
    ) -> Dict[str, Any]:
        record = {
            "id": str(uuid.uuid4()),
            "user_id": normalize_user_key(user_id),
            "channel": channel,
            "entity_type": entity_type,
            "entity_value": entity_value,
            "credit_score": credit_score,
            "risk_level": risk_level,
            "penalty_breakdown": penalty_breakdown,
            "what_if_text": "\n".join(what_if_scenarios or []),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        if is_whitelisted is not None:
            record["is_whitelisted"] = is_whitelisted
        cls.HISTORY.insert(0, record)
        AsyncTaskQueue.fire_and_forget(SupabasePgStore.insert_lookup_history, record)
        return record

    @classmethod
    def list_history(cls, user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        owner = normalize_user_key(user_id)
        if not owner:
            return []
        stored = SupabasePgStore.list_lookup_history(user_id=owner, limit=limit)
        items = [item for item in cls.HISTORY if item.get("user_id") == owner]
        if stored:
            newest = datetime.fromisoformat(stored[0]["created_at"])
            waiting = [i for i in items if datetime.fromisoformat(i["created_at"]) > newest]
            items = waiting + stored
        return items[: max(1, min(limit, 100))]


class BankRepository:

    BANKS: Dict[str, Dict[str, Any]] = {
        "970415": {
            "bin": "970415",
            "code": "ICB",
            "short_name": "VietinBank",
            "name": "Ngân hàng TMCP Công Thương Việt Nam",
            "account_no_regex": r"^[0-9]{8,16}$",
            "is_napas_supported": True,
            "is_active": True,
        },
        "970422": {
            "bin": "970422",
            "code": "MB",
            "short_name": "MBBank",
            "name": "Ngân hàng TMCP Quân Đội",
            "account_no_regex": r"^[0-9]{9,15}$",
            "is_napas_supported": True,
            "is_active": True,
        },
        "970436": {
            "bin": "970436",
            "code": "VCB",
            "short_name": "Vietcombank",
            "name": "Ngân hàng TMCP Ngoại Thương Việt Nam",
            "account_no_regex": r"^[0-9]{10,13}$",
            "is_napas_supported": True,
            "is_active": True,
        },
        "970407": {
            "bin": "970407",
            "code": "TCB",
            "short_name": "Techcombank",
            "name": "Ngân hàng TMCP Kỹ Thương Việt Nam",
            "account_no_regex": r"^[0-9]{10,14}$",
            "is_napas_supported": True,
            "is_active": True,
        },
    }

    @classmethod
    def list_banks(cls, include_inactive: bool = False) -> List[Dict[str, Any]]:
        pg_banks = SupabasePgStore.list_banks(include_inactive=include_inactive)
        if pg_banks:
            return pg_banks
        banks = list(cls.BANKS.values())
        if not include_inactive:
            banks = [b for b in banks if b.get("is_active", True)]
        return banks

    @classmethod
    def upsert_bank(cls, payload: Dict[str, Any], actor_id: str = "admin") -> Dict[str, Any]:
        regex = payload.get("account_no_regex", r"^[0-9]{6,19}$")
        re.compile(regex)
        bank_bin = str(payload["bin"]).strip()
        old_val = dict(cls.BANKS[bank_bin]) if bank_bin in cls.BANKS else None
        record = {
            "bin": bank_bin,
            "code": payload["code"].strip().upper(),
            "short_name": payload["short_name"].strip(),
            "name": payload["name"].strip(),
            "account_no_regex": regex,
            "is_napas_supported": bool(payload.get("is_napas_supported", True)),
            "is_active": bool(payload.get("is_active", True)),
        }
        cls.BANKS[bank_bin] = record
        SupabasePgStore.upsert_bank(record)
        HotLookupCache.invalidate(f"bank_bin:{bank_bin}")
        AuditRepository.record(
            action="UPSERT_BANK",
            target_table="banks",
            target_id=bank_bin,
            old_values=old_val,
            new_values=record,
            actor_id=actor_id,
        )
        return record


class OutboxSyncService:

    APPROVED_PHASHES: List[str] = []
    OUTBOX_QUEUE: Dict[str, Dict[str, Any]] = {}

    @classmethod
    def sync_approved_report(
        cls,
        report: Dict[str, Any],
        neo4j_driver: Optional[Any] = None,
        simulate_failure: bool = False,
    ) -> str:
        report_id = report["report_id"]
        cls.OUTBOX_QUEUE[report_id] = {
            "type": "REPORT_APPROVAL",
            "payload": report,
            "sync_status": "PENDING",
        }
        if simulate_failure:
            cls.OUTBOX_QUEUE[report_id]["sync_status"] = "FAILED"
            report["sync_status"] = "FAILED"
            return "FAILED"

        entity_val = report["entity_value"]
        if neo4j_driver is not None:
            try:
                from backend.app.core.config import settings
                db_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
                with neo4j_driver.session(**db_kwargs) as session:
                    label_map = {
                        "phone_number": ("PhoneNumber", "TARGETS_PHONE"),
                        "bank_account": ("BankAccount", "TARGETS_ACCOUNT"),
                        "domain": ("Domain", "TARGETS_DOMAIN"),
                        "social_profile": ("SocialProfile", "TARGETS_PROFILE"),
                    }
                    label, rel = label_map.get(report["entity_type"], ("BankAccount", "TARGETS_ACCOUNT"))
                    cypher = f"""
                    MERGE (r:ScamReport {{report_id: $report_id}})
                    SET r.status = 'APPROVED', r.title = $title, r.incident_type = $incident_type
                    MERGE (e:{label} {{value: $val}})
                    SET e.risk_level = 'CRITICAL'
                    MERGE (r)-[:{rel}]->(e)
                    """
                    session.run(
                        cypher,
                        report_id=report_id,
                        title=report.get("description", "")[:120],
                        incident_type=report.get("incident_type", "SCAM"),
                        val=entity_val,
                    )
            except Exception:
                cls.OUTBOX_QUEUE[report_id]["sync_status"] = "FAILED"
                report["sync_status"] = "FAILED"
                SupabasePgStore.update_report_sync_status(report_id, "FAILED")
                return "FAILED"

        GraphService.OFFLINE_REGISTRY[entity_val] = {
            "depth": 1,
            "penalty": 100.0,
            "reason": report.get("description") or f"Báo cáo đã duyệt #{report_id}",
        }
        phash = report.get("evidence_phash")
        if phash and phash not in cls.APPROVED_PHASHES:
            cls.APPROVED_PHASHES.append(phash)

        cls.OUTBOX_QUEUE[report_id]["sync_status"] = "SYNCED"
        report["sync_status"] = "SYNCED"
        SupabasePgStore.update_report_sync_status(report_id, "SYNCED")
        HotLookupCache.invalidate(
            f"graph_risk:{entity_val}",
            f"pg_blacklist:{entity_val}",
            f"domain:{entity_val}",
            "approved_phashes",
        )
        return "SYNCED"

    @classmethod
    def sync_accepted_dispute(cls, report: Dict[str, Any], neo4j_driver: Optional[Any] = None) -> str:
        entity_val = report["entity_value"]
        if neo4j_driver is not None:
            try:
                from backend.app.core.config import settings
                db_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
                with neo4j_driver.session(**db_kwargs) as session:
                    session.run(
                        """
                        MATCH (r:ScamReport {report_id: $report_id})
                        SET r.status = 'DISPUTED_CLEARED'
                        WITH r
                        OPTIONAL MATCH (r)--(e)
                        WHERE e IS NOT NULL
                          AND NOT EXISTS {
                              MATCH (other:ScamReport {status: 'APPROVED'})--(e)
                              WHERE other.report_id <> $report_id
                          }
                        SET e.risk_level = 'SAFE'
                        """,
                        report_id=report["report_id"],
                    )
            except Exception:
                return "FAILED"

        GraphService.OFFLINE_REGISTRY.pop(entity_val, None)
        phash = report.get("evidence_phash")
        if phash and phash in cls.APPROVED_PHASHES:
            cls.APPROVED_PHASHES.remove(phash)
        HotLookupCache.invalidate(
            f"graph_risk:{entity_val}",
            f"pg_blacklist:{entity_val}",
            f"domain:{entity_val}",
            "approved_phashes",
        )
        return "SYNCED"

    @classmethod
    def retry_failed(cls, neo4j_driver: Optional[Any] = None) -> Dict[str, Any]:
        for pg_rep in SupabasePgStore.list_unsynced_approved_reports():
            rid = pg_rep["report_id"]
            if rid not in cls.OUTBOX_QUEUE:
                cls.OUTBOX_QUEUE[rid] = {
                    "type": "REPORT_APPROVAL",
                    "payload": pg_rep,
                    "sync_status": pg_rep.get("sync_status", "FAILED"),
                }
        retried = []
        for key, item in list(cls.OUTBOX_QUEUE.items()):
            if item.get("sync_status") in ("FAILED", "PENDING"):
                status = cls.sync_approved_report(
                    item["payload"],
                    neo4j_driver=neo4j_driver,
                    simulate_failure=False,
                )
                retried.append({"id": key, "sync_status": status})
        return {"retried_count": len(retried), "items": retried}
