import threading
import time
from typing import Any, Dict

from backend.app.core.domain_store import DomainStore
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool


class OfficialDomains:
    """What administrators added to, or switched off in, the built-in list of official sites."""

    REFRESH_SEC = 30.0

    _rows: Dict[str, Dict[str, Any]] = {}
    _next_refresh = 0.0
    _refreshing = threading.Lock()

    @classmethod
    def rows(cls) -> Dict[str, Dict[str, Any]]:
        if time.monotonic() >= cls._next_refresh and SupabasePgStore.is_enabled() and not PgConnectionPool.recently_failed():
            cls._refresh()
        return cls._rows

    @classmethod
    def _refresh(cls) -> None:
        if not cls._refreshing.acquire(blocking=False):
            return
        try:
            cls._rows = {row["domain"]: row for row in DomainStore.list_official()}
        except StoreUnavailable:
            pass
        finally:
            cls._next_refresh = time.monotonic() + cls.REFRESH_SEC
            cls._refreshing.release()

    @classmethod
    def remember(cls, row: Dict[str, Any]) -> None:
        cls._rows = {**cls._rows, row["domain"]: row}

    @classmethod
    def covers(cls, domain: str, built_in: "frozenset[str]") -> bool:
        rows = cls.rows()
        labels = domain.split(".")
        for start in range(len(labels) - 1):
            name = ".".join(labels[start:])
            row = rows.get(name)
            if name in built_in if row is None else row["is_active"]:
                return True
        return False
