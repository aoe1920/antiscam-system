import argparse
import ipaddress
import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple

from backend.app.core.database import get_neo4j_driver
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.services.short_link_service import ShortLinkService
from backend.app.services.url_service import UrlService


class ThreatFeedSyncService:

    FEEDS: Tuple[Tuple[str, str, str], ...] = (
        ("openphish", "https://openphish.com/feed.txt", "PHISHING"),
        ("malware_blackbook", "https://raw.githubusercontent.com/stamparm/blackbook/master/blackbook.txt", "MALWARE"),
        (
            "phishing_database",
            "https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt",
            "PHISHING",
        ),
    )

    CDN_AND_HOSTING_SKIP = (
        "github.io",
        "githubusercontent.com",
        "pages.dev",
        "workers.dev",
        "vercel.app",
        "netlify.app",
        "web.app",
        "firebaseapp.com",
        "blogspot.com",
        "wordpress.com",
        "docs.google.com",
        "drive.google.com",
    )

    BATCH_SIZE = 100
    LAST_SYNC_SUMMARY: Dict[str, Any] = {}

    @classmethod
    def extract_clean_domain(cls, raw_entry: str) -> Optional[Tuple[str, str]]:
        line = (raw_entry or "").strip()
        if not line or line.startswith(("#", ";", "//")):
            return None
        if "://" not in line:
            full_url = "http://" + line
        else:
            full_url = line
        try:
            parsed = urllib.parse.urlsplit(full_url)
            raw_host = (parsed.hostname or "").lower().strip(".")
        except Exception:
            return None
        asc_host, _, _ = UrlService._decode_idn_domain(raw_host)
        if not asc_host or "." not in asc_host or len(asc_host) > 253:
            return None
        try:
            ipaddress.ip_address(asc_host)
            return None
        except ValueError:
            pass
        if UrlService.is_whitelisted_domain(asc_host):
            return None
        if asc_host in ShortLinkService.HOSTS or any(
            asc_host == h or asc_host.endswith(f".{h}") for h in cls.CDN_AND_HOSTING_SKIP
        ):
            return None
        return asc_host, full_url[:2000]

    @classmethod
    def classify_domain_record(cls, domain: str, full_url: str, default_threat: str) -> Tuple[str, Optional[str]]:
        haystack = f"{domain} {full_url.lower()}"
        for brand_token, (b_threat, b_label) in UrlService.PROTECTED_BRANDS.items():
            if len(brand_token) <= 3:
                matched = re.search(rf"(?<![a-z0-9]){re.escape(brand_token)}(?![a-z0-9])", domain) is not None
            else:
                matched = brand_token in haystack
            if matched:
                return b_threat, b_label

        asc, uni, used_idn = UrlService._decode_idn_domain(domain)
        spoof = UrlService.detect_homograph_or_typosquat(asc, uni, used_idn)
        if spoof is not None:
            return str(spoof["threat_type"]), str(spoof["target_brand"])
        return default_threat, None

    @classmethod
    def parse_feed_payload(
        cls,
        raw_text: str,
        source: str,
        default_threat: str,
        limit: int,
    ) -> List[Dict[str, Optional[str]]]:
        entries: List[str] = []
        stripped = (raw_text or "").strip()
        if not stripped:
            return []
        if stripped.startswith(("[", "{")):
            try:
                parsed_json = json.loads(stripped)
                items = parsed_json if isinstance(parsed_json, list) else (parsed_json.get("data") or [])
                for item in items:
                    if isinstance(item, dict) and item.get("url"):
                        entries.append(str(item["url"]))
                    elif isinstance(item, str):
                        entries.append(item)
            except Exception:
                entries = stripped.splitlines()
        else:
            entries = stripped.splitlines()

        records: List[Dict[str, Optional[str]]] = []
        seen = set()
        for raw_line in entries:
            norm = cls.extract_clean_domain(raw_line)
            if not norm:
                continue
            domain, full_url = norm
            if domain in seen:
                continue
            seen.add(domain)
            t_type, t_brand = cls.classify_domain_record(domain, full_url, default_threat)
            records.append(
                {
                    "domain": domain,
                    "original_url": full_url,
                    "threat_type": t_type,
                    "target_brand": t_brand,
                    "source": source,
                }
            )
            if len(records) >= limit:
                break
        return records

    @classmethod
    def fetch_remote_text(cls, feed_url: str, timeout_sec: float = 12.0, max_bytes: int = 262144) -> str:
        req = urllib.request.Request(
            feed_url,
            headers={"User-Agent": "SmartGuard-ThreatSync/1.0", "Accept": "application/json, text/plain, */*"},
        )
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            return resp.read(max_bytes).decode("utf-8", errors="replace")

    @classmethod
    def sync_batch_to_datastores(cls, records: List[Dict[str, Optional[str]]]) -> Dict[str, int]:
        pg_upserted = 0
        neo4j_upserted = 0
        dsn = SupabasePgStore.dsn()
        if dsn and records:
            sql = (
                "INSERT INTO malicious_domains (domain, original_url, threat_type, target_brand, is_active, reported_count) "
                "VALUES (%s, %s, %s, %s, TRUE, 1) "
                "ON CONFLICT (domain) DO UPDATE SET "
                "original_url = COALESCE(EXCLUDED.original_url, malicious_domains.original_url), "
                "threat_type = EXCLUDED.threat_type, "
                "target_brand = COALESCE(EXCLUDED.target_brand, malicious_domains.target_brand), "
                "is_active = TRUE;"
            )
            rows = [
                (r["domain"], r["original_url"], r["threat_type"], r["target_brand"])
                for r in records
            ]
            with PgConnectionPool.connect(dsn) as conn:
                with conn.cursor() as cur:
                    for start in range(0, len(rows), cls.BATCH_SIZE):
                        cur.executemany(sql, rows[start : start + cls.BATCH_SIZE])
                conn.commit()
            pg_upserted = len(rows)

        driver = get_neo4j_driver()
        if driver is not None and records:
            from backend.app.core.config import settings

            cypher = (
                "UNWIND $rows AS row "
                "MERGE (d:Domain {value: row.domain}) "
                "SET d.domain = row.domain, "
                "d.original_url = row.original_url, "
                "d.threat_type = row.threat_type, "
                "d.target_brand = row.target_brand, "
                "d.source = row.source, "
                "d.is_active = true"
            )
            session_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
            with driver.session(**session_kwargs) as session:
                session.run(cypher, rows=records).consume()
            neo4j_upserted = len(records)

        return {"postgres_synced": pg_upserted, "neo4j_synced": neo4j_upserted}

    @classmethod
    def run_sync(
        cls,
        limit_per_source: int = 150,
        dry_run: bool = False,
        fetcher: Optional[Callable[[str], str]] = None,
    ) -> Dict[str, Any]:
        safe_limit = max(1, min(int(limit_per_source), 1000))
        fetch_fn = fetcher or cls.fetch_remote_text
        combined: Dict[str, Dict[str, Optional[str]]] = {}
        per_source_counts: Dict[str, int] = {}
        source_errors: Dict[str, str] = {}

        for source_name, feed_url, default_threat in cls.FEEDS:
            try:
                raw = fetch_fn(feed_url)
                parsed_rows = cls.parse_feed_payload(raw, source_name, default_threat, safe_limit)
                per_source_counts[source_name] = len(parsed_rows)
                for row in parsed_rows:
                    dom = str(row["domain"])
                    if dom not in combined or (not combined[dom].get("target_brand") and row.get("target_brand")):
                        combined[dom] = row
            except Exception as exc:
                per_source_counts[source_name] = 0
                source_errors[source_name] = str(exc)[:180]

        deduped = list(combined.values())
        db_stats = {"postgres_synced": 0, "neo4j_synced": 0}
        if not dry_run and deduped:
            db_stats = cls.sync_batch_to_datastores(deduped)
            from backend.app.core.runtime_infra import HotLookupCache
            HotLookupCache.invalidate_prefix("domain:")

        summary = {
            "synced_at": datetime.now(timezone.utc).isoformat(),
            "dry_run": dry_run,
            "unique_domains_prepared": len(deduped),
            "per_source_counts": per_source_counts,
            "source_errors": source_errors,
            "postgres_synced": db_stats["postgres_synced"],
            "neo4j_synced": db_stats["neo4j_synced"],
            "sample_domains": [r["domain"] for r in deduped[:8]],
        }
        cls.LAST_SYNC_SUMMARY = summary
        return summary


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=150)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    summary = ThreatFeedSyncService.run_sync(limit_per_source=args.limit, dry_run=args.dry_run)
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
