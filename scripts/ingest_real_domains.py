import argparse
import ipaddress
import os
import ssl
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx
import psycopg
from neo4j import GraphDatabase

OPENPHISH_FEED = "https://openphish.com/feed.txt"
PHISHING_DB_FEED = "https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt"

BANK_KEYWORDS = {
    "vietcombank": "Vietcombank",
    "vcb": "Vietcombank",
    "bidv": "BIDV",
    "techcombank": "Techcombank",
    "mbbank": "MBBank",
    "agribank": "Agribank",
    "vietinbank": "VietinBank",
    "tpbank": "TPBank",
    "vpbank": "VPBank",
    "sacombank": "Sacombank",
    "acb": "ACB",
    "momo": "MoMo",
    "zalopay": "ZaloPay",
}

ECOMMERCE_KEYWORDS = {
    "shopee": "Shopee",
    "lazada": "Lazada",
    "tiki": "Tiki",
    "sendo": "Sendo",
}


def load_env() -> Dict[str, str]:
    env = dict(os.environ)
    env_file = Path(".env")
    if env_file.exists():
        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                env.setdefault(key.strip(), value.strip())
    return env


def normalize_domain(raw_url: str) -> Optional[Tuple[str, str]]:
    url = raw_url.strip()
    if not url or url.startswith("#"):
        return None
    if "://" not in url:
        url = f"http://{url}"
    try:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower().strip(".")
    except Exception:
        return None
    if host.startswith("www."):
        host = host[4:]
    if not host or "." not in host or len(host) > 255:
        return None
    try:
        ipaddress.ip_address(host)
        return None
    except ValueError:
        pass
    return host, url


def classify_threat(domain: str, url: str, default_threat: str) -> Tuple[str, Optional[str]]:
    haystack = f"{domain} {url}".lower()
    for kw, brand in BANK_KEYWORDS.items():
        if kw in haystack:
            return "FAKE_BANK", brand
    for kw, brand in ECOMMERCE_KEYWORDS.items():
        if kw in haystack:
            return "SCAM_ECOMMERCE", brand
    return default_threat, None


def fetch_feed(client: httpx.Client, feed_url: str, source: str, default_threat: str, limit: int) -> List[Dict[str, Optional[str]]]:
    records: List[Dict[str, Optional[str]]] = []
    seen = set()
    try:
        resp = client.get(feed_url)
        resp.raise_for_status()
    except Exception as exc:
        print(f"[WARN] Failed to fetch {source} ({feed_url}): {exc}")
        return records

    for line in resp.text.splitlines():
        normalized = normalize_domain(line)
        if not normalized:
            continue
        domain, original_url = normalized
        if domain in seen:
            continue
        seen.add(domain)
        threat_type, target_brand = classify_threat(domain, original_url, default_threat)
        records.append(
            {
                "domain": domain,
                "original_url": original_url[:2000],
                "threat_type": threat_type,
                "target_brand": target_brand,
                "source": source,
            }
        )
        if len(records) >= limit:
            break
    print(f"[INFO] Fetched {len(records)} unique domains from {source}")
    return records


def upsert_supabase(env: Dict[str, str], records: List[Dict[str, Optional[str]]]) -> int:
    dsn = env.get("DATABASE_URL", "")
    if not dsn:
        raise RuntimeError("Missing DATABASE_URL in .env")
    if dsn.startswith("postgresql+psycopg://"):
        dsn = "postgresql://" + dsn[len("postgresql+psycopg://"):]
    elif dsn.startswith("postgresql+asyncpg://"):
        dsn = "postgresql://" + dsn[len("postgresql+asyncpg://"):]

    sql = """
        INSERT INTO malicious_domains (domain, original_url, threat_type, target_brand, is_active, reported_count)
        VALUES (%s, %s, %s, %s, TRUE, 1)
        ON CONFLICT (domain) DO UPDATE SET
            original_url = COALESCE(EXCLUDED.original_url, malicious_domains.original_url),
            threat_type = EXCLUDED.threat_type,
            target_brand = COALESCE(EXCLUDED.target_brand, malicious_domains.target_brand),
            is_active = TRUE,
            reported_count = malicious_domains.reported_count + 1
    """
    rows = [
        (r["domain"], r["original_url"], r["threat_type"], r["target_brand"])
        for r in records
    ]
    with psycopg.connect(dsn, connect_timeout=15) as conn:
        with conn.cursor() as cur:
            cur.executemany(sql, rows)
            cur.execute("SELECT COUNT(*) FROM malicious_domains;")
            total = cur.fetchone()[0]
        conn.commit()
    return int(total)


def upsert_neo4j(env: Dict[str, str], records: List[Dict[str, Optional[str]]]) -> int:
    uri = env.get("NEO4J_URI", "")
    user = env.get("NEO4J_USERNAME") or env.get("NEO4J_USER", "neo4j")
    password = env.get("NEO4J_PASSWORD", "")
    database = env.get("NEO4J_DATABASE") or None
    if not uri or not password:
        raise RuntimeError("Missing NEO4J_URI or NEO4J_PASSWORD in .env")

    cypher = """
        UNWIND $rows AS row
        MERGE (d:Domain {value: row.domain})
        SET d.domain = row.domain,
            d.original_url = row.original_url,
            d.threat_type = row.threat_type,
            d.target_brand = row.target_brand,
            d.source = row.source,
            d.is_active = true
    """
    driver = GraphDatabase.driver(uri, auth=(user, password))
    driver.verify_connectivity()
    session_kwargs = {"database": database} if database else {}
    with driver.session(**session_kwargs) as session:
        session.run(cypher, rows=records)
        total = session.run("MATCH (d:Domain) RETURN count(d) AS c").single()["c"]
    driver.close()
    return int(total)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=100)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    limit = max(1, min(args.limit, 500))
    timeout = httpx.Timeout(20.0, connect=10.0)
    headers = {"User-Agent": "SmartGuard-ThreatIntel/1.0"}

    combined: Dict[str, Dict[str, Optional[str]]] = {}
    with httpx.Client(timeout=timeout, headers=headers, follow_redirects=True, verify=ssl.create_default_context()) as client:
        for rec in fetch_feed(client, OPENPHISH_FEED, "openphish", "PHISHING", limit):
            combined[str(rec["domain"])] = rec
        for rec in fetch_feed(client, PHISHING_DB_FEED, "phishing_database", "PHISHING", limit):
            combined.setdefault(str(rec["domain"]), rec)

    records = list(combined.values())
    print(f"[INFO] Total unique malicious domains prepared: {len(records)}")
    if not records:
        print("[ERROR] No domains fetched from upstream feeds.")
        return 1

    if args.dry_run:
        for sample in records[:10]:
            print(f"  - {sample['domain']} [{sample['threat_type']}] ({sample['source']})")
        return 0

    env = load_env()
    pg_total = upsert_supabase(env, records)
    neo4j_total = upsert_neo4j(env, records)
    print(f"[OK] Supabase malicious_domains total: {pg_total}")
    print(f"[OK] Neo4j :Domain nodes total: {neo4j_total}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
