import hashlib
import time
from typing import Any, Dict, List, Optional, Tuple

from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore, _failure
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.schemas.verification import EntityType
from backend.app.services.repositories import OutboxSyncService
from backend.app.services.verification_service import VerificationService


class OfflineListService:
    """Reported numbers the app can look up on the phone itself. Only hashes leave the server."""

    PREFIX = "smartguard-offline-v1"
    MAX_ITEMS = 5000
    CACHE_SEC = 30.0

    _cached: Optional[Tuple[float, Dict[str, Any]]] = None

    @classmethod
    def hash_number(cls, entity_type: EntityType, number: str) -> str:
        kind = "phone" if entity_type == EntityType.PHONE else "account"
        clean = VerificationService._normalize_number(entity_type, number).upper()
        return hashlib.sha256(f"{cls.PREFIX}:{kind}:{clean}".encode("utf-8")).hexdigest()

    @classmethod
    def _stored(cls, dsn: str) -> List[Tuple[str, str]]:
        try:
            with PgConnectionPool.connection(dsn, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT kind, number FROM (
                            SELECT 'phone_number' AS kind, phone_number AS number, last_reported_at
                            FROM phone_numbers WHERE is_blacklisted
                            UNION ALL
                            SELECT 'bank_account', account_number, MAX(last_reported_at)
                            FROM bank_accounts WHERE is_blacklisted GROUP BY account_number
                        ) reported
                        ORDER BY last_reported_at DESC NULLS LAST, number
                        LIMIT %s;
                        """,
                        (cls.MAX_ITEMS + 1,),
                    )
                    return [(row[0], row[1]) for row in cur.fetchall()]
        except Exception as exc:
            raise _failure(exc) from exc

    @staticmethod
    def _in_memory() -> List[Tuple[str, str]]:
        entries = list(OutboxSyncService.OUTBOX_QUEUE.values())
        kinds = (EntityType.PHONE.value, EntityType.BANK_ACCOUNT.value)
        cleared = {e["payload"]["entity_value"] for e in entries if e["type"] == "DISPUTE_ACCEPTED"}
        approved = [e["payload"] for e in entries if e["type"] == "REPORT_APPROVAL"]
        return [
            (report["entity_type"], report["entity_value"])
            for report in reversed(approved)
            if report["entity_type"] in kinds and report["entity_value"] not in cleared
        ]

    @classmethod
    def _build(cls, numbers: List[Tuple[str, str]]) -> Dict[str, Any]:
        hashes: Dict[EntityType, set] = {EntityType.PHONE: set(), EntityType.BANK_ACCOUNT: set()}
        for kind, number in numbers[: cls.MAX_ITEMS]:
            entity_type = EntityType(kind)
            hashes[entity_type].add(cls.hash_number(entity_type, number))
        phones, accounts = sorted(hashes[EntityType.PHONE]), sorted(hashes[EntityType.BANK_ACCOUNT])
        truncated = len(numbers) > cls.MAX_ITEMS
        content = "|".join([cls.PREFIX, str(truncated), *phones, "", *accounts])
        return {
            "version": hashlib.sha256(content.encode("utf-8")).hexdigest()[:16],
            "algorithm": "SHA-256",
            "prefix": cls.PREFIX,
            "phones": phones,
            "accounts": accounts,
            "total": len(phones) + len(accounts),
            "truncated": truncated,
        }

    @classmethod
    def current(cls) -> Dict[str, Any]:
        dsn = SupabasePgStore.dsn()
        if not dsn:
            return cls._build(cls._in_memory())
        cached = cls._cached
        if cached and time.monotonic() < cached[0]:
            return cached[1]
        payload = cls._build(cls._stored(dsn))
        cls._cached = (time.monotonic() + cls.CACHE_SEC, payload)
        return payload
