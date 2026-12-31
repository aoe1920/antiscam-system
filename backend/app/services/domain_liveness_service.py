import argparse
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional

from backend.app.core import net_guard
from backend.app.core.domain_store import DomainStore
from backend.app.core.pg_store import SupabasePgStore


class DomainLivenessService:
    """Looks whether reported domains still answer. It never clears a report."""

    ALIVE = "ALIVE"
    DEAD = "DEAD"
    SECONDS_PER_TRY = 3.0
    WORKERS = 8
    # A proxy in front of the site answers with these when the site itself is gone.
    SITE_GONE_CODES = range(520, 531)

    @classmethod
    def check(cls, domain: str) -> Optional[str]:
        """ALIVE, DEAD, or None when the check told nothing."""
        for scheme in ("https", "http"):
            try:
                reply = net_guard.read_headers(f"{scheme}://{domain}/", time.monotonic() + cls.SECONDS_PER_TRY)
            except net_guard.NoAnswer:
                continue
            except net_guard.LookupFailed:
                return None
            except (net_guard.NameNotFound, net_guard.BlockedAddress):
                return cls.DEAD
            except net_guard.Unreachable:
                return cls.ALIVE
            return cls.DEAD if reply.status in cls.SITE_GONE_CODES else cls.ALIVE
        return cls.DEAD

    @classmethod
    def run(cls, limit: int) -> List[Dict[str, Any]]:
        """Checks the domains that have waited longest."""
        domains = DomainStore.next_to_check(limit)
        with ThreadPoolExecutor(max_workers=cls.WORKERS) as pool:
            found = dict(zip(domains, pool.map(cls.check, domains)))
        if found:
            DomainStore.save_live_status(found)
        return [{"domain": domain, "live_status": status or "UNKNOWN"} for domain, status in found.items()]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=100)
    args = parser.parse_args()
    if not SupabasePgStore.is_enabled():
        print(json.dumps({"checked": 0, "message": "DATABASE_URL is not set"}))
        return 0
    results = DomainLivenessService.run(args.limit)
    dead = sum(result["live_status"] == DomainLivenessService.DEAD for result in results)
    print(json.dumps({"checked": len(results), "dead": dead}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
