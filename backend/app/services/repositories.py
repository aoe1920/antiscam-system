import re
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Sequence

from backend.app.core.account_status import USER_STORE
from backend.app.core.audit import current_actor, mask_phone, scrub
from backend.app.core.database import is_neo4j_configured
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.runtime_infra import AsyncTaskQueue, HotLookupCache
from backend.app.services import private_text
from backend.app.services.bank_account_service import BANKS_CACHE_KEY, check_logo, check_pattern
from backend.app.services.graph_service import GraphService
from backend.app.services.report_entities import ReportEntity, entities_of, reporter_hash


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
        actor_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        entry = {
            "id": str(uuid.uuid4()),
            "actor_id": actor_id or current_actor(),
            "action": action,
            "target_table": target_table,
            "target_id": target_id,
            "old_values": scrub(old_values or {}),
            "new_values": scrub(new_values or {}),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        cls.LOGS.insert(0, entry)
        SupabasePgStore.insert_audit_log(entry)
        return entry

    @classmethod
    def list_logs(cls, limit: int = 50) -> List[Dict[str, Any]]:
        rows = SupabasePgStore.list_audit_logs(limit=limit)
        if not rows:
            people = {user.get("user_id"): user for user in list(USER_STORE.values())}
            rows = [
                {
                    **entry,
                    "actor_name": people.get(entry["actor_id"], {}).get("full_name"),
                    "actor_phone": people.get(entry["actor_id"], {}).get("phone"),
                }
                for entry in cls.LOGS[: max(1, min(limit, 200))]
            ]
        for row in rows:
            phone = row.pop("actor_phone", None)
            row["actor_phone_masked"] = mask_phone(phone) if phone else None
        return rows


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
    def update_configs(cls, updates: Dict[str, Any], actor_id: Optional[str] = None) -> Dict[str, Any]:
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
        SupabasePgStore.upsert_system_configs(updates)
        cls.CONFIGS = candidate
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
    MESSAGE_TYPES = {"text", "content_text", "post_content", "voice_note", "audio_call"}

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
            "entity_value": private_text.shorten(entity_value) if entity_type in cls.MESSAGE_TYPES else entity_value,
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
        items = [item for item in list(cls.HISTORY) if item.get("user_id") == owner]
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
    def upsert_bank(cls, payload: Dict[str, Any], actor_id: Optional[str] = None) -> Dict[str, Any]:
        regex = check_pattern(payload.get("account_no_regex", r"^[0-9]{6,19}$"))
        logo = payload.get("logo_url")
        logo = check_logo(logo) if logo is not None else None
        bank_bin = str(payload["bin"]).strip()
        old_val = next((dict(b) for b in cls.list_banks(include_inactive=True) if b["bin"] == bank_bin), None)
        record = {
            "bin": bank_bin,
            "code": payload["code"].strip().upper(),
            "short_name": payload["short_name"].strip(),
            "name": payload["name"].strip(),
            "account_no_regex": regex,
            "is_napas_supported": bool(payload.get("is_napas_supported", True)),
            "is_active": bool(payload.get("is_active", True)),
            "logo_url": logo,
        }
        SupabasePgStore.upsert_bank(record)
        record["logo_url"] = ((old_val or {}).get("logo_url") if logo is None else logo) or None
        cls.BANKS[bank_bin] = record
        HotLookupCache.invalidate(f"bank_bin:{bank_bin}", BANKS_CACHE_KEY)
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

    BATCH_SIZE = 100
    APPROVED_PHASHES: List[str] = []
    OUTBOX_QUEUE: Dict[str, Dict[str, Any]] = {}
    GRAPH_TARGETS = {
        "phone_number": ("PhoneNumber", "TARGETS_PHONE"),
        "bank_account": ("BankAccount", "TARGETS_ACCOUNT"),
        "domain": ("Domain", "TARGETS_DOMAIN"),
        "social_profile": ("SocialProfile", "TARGETS_PROFILE"),
    }
    CYPHER_DROP_UNCONFIRMED = f"""
        UNWIND $rows AS row
        MATCH (r:ScamReport {{report_id: row.report_id}})-[old:{GraphService.TARGET_RELATIONS}]->(e)
        WHERE NOT e.value IN row.named
        DELETE old
        WITH DISTINCT e
        WHERE NOT EXISTS {{ MATCH (:ScamReport {{status: 'APPROVED'}})--(e) }}
        SET e.risk_level = 'SAFE'
    """
    CYPHER_CLEAR_REPORT = f"""
        MATCH (r:ScamReport {{report_id: $report_id}})
        SET r.status = 'DISPUTED_CLEARED'
        WITH r
        OPTIONAL MATCH (r)-[:{GraphService.TARGET_RELATIONS}]->(e)
        WHERE NOT EXISTS {{
            MATCH (other:ScamReport {{status: 'APPROVED'}})--(e)
            WHERE other.report_id <> $report_id
        }}
        SET e.risk_level = 'SAFE'
    """
    # Held for a whole decision, database calls included: two opposite decisions running at once
    # would leave a number cleared in one store and still flagged in another.
    DECISION_LOCK = threading.RLock()

    @classmethod
    def _record_sync(cls, kind: str, reports: List[Dict[str, Any]], sync_status: str) -> None:
        for report in reports:
            report["sync_status"] = sync_status
            cls.OUTBOX_QUEUE[report["report_id"]] = {
                "type": kind,
                "payload": report,
                "sync_status": sync_status,
            }
        SupabasePgStore.update_sync_status(
            [r["report_id"] for r in reports], sync_status, disputes=kind == "DISPUTE_ACCEPTED"
        )

    @classmethod
    def _reports_naming(cls, entity: ReportEntity) -> List[Dict[str, Any]]:
        return [
            item["payload"]
            for item in cls.OUTBOX_QUEUE.values()
            if item["type"] == "REPORT_APPROVAL"
            and item["payload"].get("status") == "APPROVED"
            and entity in entities_of(item["payload"])
        ]

    @classmethod
    def _flag_in_memory(cls, entity: ReportEntity, report: Optional[Dict[str, Any]]) -> None:
        """Flags the entity because of this report, or clears it when no approved report is left."""
        from backend.app.core.report_entity_store import ReportEntityStore
        entity_type, value = entity
        if report is None:
            GraphService.OFFLINE_REGISTRY.pop(value, None)
            return
        label, relation = cls.GRAPH_TARGETS.get(entity_type, ("BankAccount", "TARGETS_ACCOUNT"))
        seen_here = {report["report_id"], *(other["report_id"] for other in cls._reports_naming(entity))}
        GraphService.OFFLINE_REGISTRY[value] = {
            "depth": 1,
            "penalty": 100.0,
            "reason": report.get("description") or f"Báo cáo đã duyệt #{report['report_id']}",
            "path": GraphService.build_path(
                [{"type": label, "value": value}, {"type": "ScamReport", "incident_type": report.get("incident_type")}],
                [relation],
            ),
            "report_count": max(len(seen_here), ReportEntityStore.count_approved(value) or 0),
        }

    @staticmethod
    def _forget_lookups(entities: List[ReportEntity]) -> None:
        keys = [f"{prefix}:{value}" for _, value in entities for prefix in ("pg_blacklist", "domain")]
        HotLookupCache.invalidate(*keys, "approved_phashes")
        # Entities further along a path change with the ones named here.
        HotLookupCache.invalidate_prefix("graph_risk:")

    @classmethod
    def _push_approved_reports(cls, reports: List[Dict[str, Any]], neo4j_driver: Optional[Any]) -> str:
        if neo4j_driver is None:
            return "FAILED" if is_neo4j_configured() else "SYNCED"
        groups: Dict[Any, List[Dict[str, Any]]] = {}
        for report in reports:
            image, reporter = report.get("evidence_phash"), reporter_hash(report)
            for entity_type, value in entities_of(report):
                target = cls.GRAPH_TARGETS.get(entity_type, ("BankAccount", "TARGETS_ACCOUNT"))
                groups.setdefault(target, []).append(
                    {
                        "report_id": report["report_id"],
                        "title": (report.get("description") or "")[:120],
                        "incident_type": report.get("incident_type", "SCAM"),
                        "val": value,
                        "images": [image] if image else [],
                        "reporters": [reporter] if reporter else [],
                    }
                )
        confirmed = [
            {"report_id": report["report_id"], "named": [value for _, value in entities_of(report)]}
            for report in reports
            if "related_entities" in report
        ]
        try:
            from backend.app.core.config import settings
            db_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
            with neo4j_driver.session(**db_kwargs) as session:
                for (label, rel), rows in groups.items():
                    cypher = f"""
                    UNWIND $rows AS row
                    MERGE (r:ScamReport {{report_id: row.report_id}})
                    SET r.status = 'APPROVED', r.title = row.title, r.incident_type = row.incident_type
                    MERGE (e:{label} {{value: row.val}})
                    SET e.risk_level = 'CRITICAL'
                    MERGE (r)-[:{rel}]->(e)
                    FOREACH (phash IN row.images | MERGE (i:ImageHash {{value: phash}}) MERGE (r)-[:CONTAINS_IMAGE]->(i))
                    FOREACH (key IN row.reporters | MERGE (p:Reporter {{key: key}}) MERGE (p)-[:SUBMITTED]->(r))
                    """
                    session.run(cypher, rows=rows).consume()
                if confirmed:
                    session.run(cls.CYPHER_DROP_UNCONFIRMED, rows=confirmed).consume()
        except Exception:
            return "FAILED"
        return "SYNCED"

    @classmethod
    def sync_approved_report(
        cls,
        report: Dict[str, Any],
        neo4j_driver: Optional[Any] = None,
        simulate_failure: bool = False,
        dropped: Sequence[ReportEntity] = (),
    ) -> str:
        entities = entities_of(report)
        for entity in entities:
            cls._flag_in_memory(entity, report)
        phash = report.get("evidence_phash")
        if phash and phash not in cls.APPROVED_PHASHES:
            cls.APPROVED_PHASHES.append(phash)

        sync_status = "FAILED" if simulate_failure else cls._push_approved_reports([report], neo4j_driver)
        cls._record_sync("REPORT_APPROVAL", [report], sync_status)
        for entity in dropped:
            cls._flag_in_memory(entity, next(iter(cls._reports_naming(entity)), None))
        cls._forget_lookups([*entities, *dropped])
        return sync_status

    @classmethod
    def sync_accepted_dispute(cls, report: Dict[str, Any], neo4j_driver: Optional[Any] = None) -> str:
        sync_status = "SYNCED"
        if neo4j_driver is not None:
            try:
                from backend.app.core.config import settings
                db_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
                with neo4j_driver.session(**db_kwargs) as session:
                    session.run(cls.CYPHER_CLEAR_REPORT, report_id=report["report_id"]).consume()
            except Exception:
                sync_status = "FAILED"
        elif is_neo4j_configured():
            sync_status = "FAILED"

        cls.OUTBOX_QUEUE.pop(report["report_id"], None)
        entities = entities_of(report)
        for entity in entities:
            cls._flag_in_memory(entity, next(iter(cls._reports_naming(entity)), None))
        phash = report.get("evidence_phash")
        still_used = any(
            item["type"] == "REPORT_APPROVAL" and item["payload"].get("evidence_phash") == phash
            for item in cls.OUTBOX_QUEUE.values()
        )
        if phash in cls.APPROVED_PHASHES and not still_used:
            cls.APPROVED_PHASHES.remove(phash)
        cls._forget_lookups(entities)
        cls._record_sync("DISPUTE_ACCEPTED", [report], sync_status)
        return sync_status

    @staticmethod
    def _with_related_entities(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Nothing while the related entities cannot be read: syncing half a report would mark it as done."""
        from backend.app.core.report_entity_store import ReportEntityStore
        try:
            return ReportEntityStore.attach(rows)
        except StoreUnavailable:
            return []

    @classmethod
    def retry_failed(cls, neo4j_driver: Optional[Any] = None, force_all: bool = False) -> Dict[str, Any]:
        pending = {
            report_id: item
            for report_id, item in list(cls.OUTBOX_QUEUE.items())
            if force_all or item["sync_status"] in ("FAILED", "PENDING")
        }
        for kind, rows in (
            ("REPORT_APPROVAL", SupabasePgStore.list_unsynced_approved_reports(include_synced=force_all)),
            ("DISPUTE_ACCEPTED", SupabasePgStore.list_unsynced_accepted_disputes(include_synced=force_all)),
        ):
            for row in cls._with_related_entities(rows):
                known = cls.OUTBOX_QUEUE.get(row["report_id"])
                if known is None or known["sync_status"] == "SYNCED":
                    pending[row["report_id"]] = {"type": kind, "payload": row}

        disputed = [i["payload"] for i in pending.values() if i["type"] == "DISPUTE_ACCEPTED"]
        approved = [i["payload"] for i in pending.values() if i["type"] == "REPORT_APPROVAL"]
        batches = [("DISPUTE_ACCEPTED", [report]) for report in disputed]
        for start in range(0, len(approved), cls.BATCH_SIZE):
            batches.append(("REPORT_APPROVAL", approved[start : start + cls.BATCH_SIZE]))

        items = []
        failed_kinds = set()
        for kind, reports in batches:
            if kind == "DISPUTE_ACCEPTED" and kind not in failed_kinds:
                status = cls.sync_accepted_dispute(reports[0], neo4j_driver=neo4j_driver)
            else:
                status = "FAILED" if kind in failed_kinds else cls._push_approved_reports(reports, neo4j_driver)
                cls._record_sync(kind, reports, status)
            if status == "FAILED":
                failed_kinds.add(kind)
            items.extend({"id": r["report_id"], "type": kind, "sync_status": status} for r in reports)
        HotLookupCache.invalidate_prefix("graph_risk:")

        failed_count = sum(1 for item in items if item["sync_status"] == "FAILED")
        return {
            "retried_count": len(items),
            "synced_count": len(items) - failed_count,
            "failed_count": failed_count,
            "items": items,
        }
