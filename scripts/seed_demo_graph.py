import argparse
import os
import random
import sys
from collections import deque
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

ALLOWED_SCHEMES = ("bolt", "neo4j")
LOOPBACK_HOSTS = ("localhost", "127.0.0.1", "::1")

DEMO_IDS = {
    "demo_1hop_report": "demo_rep_0001",
    "demo_1hop_phone": "0900000001",
    "demo_1hop_account": "190000000001",
    "demo_2hop_phone": "0900000002",
    "demo_3hop_phone": "0900000003",
    "demo_3hop_bridge_phone": "0900000004",
    "demo_4hop_phone": "0900000005",
}


def validate_local_demo_uri(uri: str, confirm_local_demo: bool) -> None:
    if not confirm_local_demo:
        raise ValueError("Refusing to seed without --confirm-local-demo flag.")
    cleaned = (uri or "").strip()
    if not cleaned:
        raise ValueError("Refusing to seed: NEO4J URI is empty.")
    try:
        parsed = urlsplit(cleaned)
    except ValueError as exc:
        raise ValueError(f"Refusing to seed: invalid URI ({exc}).") from exc
    scheme = (parsed.scheme or "").lower()
    if scheme not in ALLOWED_SCHEMES:
        raise ValueError(
            f"Refusing to seed: scheme '{scheme}' is not allowed; only {ALLOWED_SCHEMES} are permitted for local demo."
        )
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host or host not in LOOPBACK_HOSTS:
        raise ValueError(
            f"Refusing to seed: host '{host or '<empty>'}' is not strictly loopback ({LOOPBACK_HOSTS})."
        )


def build_demo_graph_data(seed: int = 42, target_nodes: int = 1250) -> Dict[str, Any]:
    if target_nodes < 1000:
        raise ValueError("target_nodes must be >= 1000")

    rng = random.Random(seed)
    incident_types = ("DEPOSIT_SCAM", "TASK_SCAM", "AUTHORITY_IMPERSONATION", "PHISHING")
    phones: List[Dict[str, Any]] = []
    accounts: List[Dict[str, Any]] = []
    domains: List[Dict[str, Any]] = []
    images: List[Dict[str, Any]] = []
    reports: List[Dict[str, Any]] = []
    edges: List[Dict[str, Any]] = []

    def add_phone(val: str) -> None:
        phones.append({"value": val, "phone": val, "demo_seed": True})

    def add_account(val: str) -> None:
        accounts.append({"value": val, "account_number": val, "demo_seed": True})

    def add_domain(val: str) -> None:
        domains.append({"value": val, "demo_seed": True})

    def add_image(val: str) -> None:
        images.append({"value": val, "demo_seed": True})

    def add_report(rid: str, inc: str, title: str) -> None:
        reports.append({"report_id": rid, "status": "APPROVED", "incident_type": inc, "title": title, "demo_seed": True})

    def add_edge(src_label: str, src_key: str, rel: str, dst_label: str, dst_key: str) -> None:
        edges.append(
            {
                "src_label": src_label,
                "src_key": src_key,
                "rel": rel,
                "dst_label": dst_label,
                "dst_key": dst_key,
                "demo_seed": True,
            }
        )

    # Explicit 1-hop, 2-hop, 3-hop, and 4-hop demo cluster (isolated from bulk rings).
    add_report(DEMO_IDS["demo_1hop_report"], "DEPOSIT_SCAM", "Báo cáo mẫu demo đường đi 1-3 bước")
    add_phone(DEMO_IDS["demo_1hop_phone"])
    add_account(DEMO_IDS["demo_1hop_account"])
    add_phone(DEMO_IDS["demo_2hop_phone"])
    add_phone(DEMO_IDS["demo_3hop_phone"])
    add_phone(DEMO_IDS["demo_3hop_bridge_phone"])
    add_phone(DEMO_IDS["demo_4hop_phone"])

    add_edge("ScamReport", DEMO_IDS["demo_1hop_report"], "TARGETS_PHONE", "PhoneNumber", DEMO_IDS["demo_1hop_phone"])
    add_edge("ScamReport", DEMO_IDS["demo_1hop_report"], "TARGETS_ACCOUNT", "BankAccount", DEMO_IDS["demo_1hop_account"])
    add_edge("PhoneNumber", DEMO_IDS["demo_2hop_phone"], "USED_TO_RECEIVE", "BankAccount", DEMO_IDS["demo_1hop_account"])
    add_edge("PhoneNumber", DEMO_IDS["demo_3hop_bridge_phone"], "USED_TO_RECEIVE", "BankAccount", DEMO_IDS["demo_1hop_account"])
    add_edge("PhoneNumber", DEMO_IDS["demo_3hop_phone"], "SHARED_CONTACT", "PhoneNumber", DEMO_IDS["demo_3hop_bridge_phone"])
    add_edge("PhoneNumber", DEMO_IDS["demo_4hop_phone"], "SHARED_CONTACT", "PhoneNumber", DEMO_IDS["demo_3hop_phone"])

    # Bulk synthetic graph starting at index 100 so demo cluster stays clean.
    base_count = len(phones) + len(accounts) + len(domains) + len(images) + len(reports)
    remaining = max(0, target_nodes - base_count)
    n_reports = max(150, int(remaining * 0.20))
    n_phones = max(250, int(remaining * 0.28))
    n_accounts = max(250, int(remaining * 0.28))
    n_domains = max(120, int(remaining * 0.16))
    n_images = max(50, remaining - n_reports - n_phones - n_accounts - n_domains)

    bulk_reports = []
    for i in range(n_reports):
        idx = 100 + i
        rid = f"demo_rep_{idx:04d}"
        inc = incident_types[i % len(incident_types)]
        add_report(rid, inc, f"Báo cáo mô phỏng #{idx} ({inc})")
        bulk_reports.append(rid)

    bulk_phones = []
    for i in range(n_phones):
        val = f"0900000{100 + i:03d}"
        add_phone(val)
        bulk_phones.append(val)

    bulk_accounts = []
    for i in range(n_accounts):
        val = f"190000000{100 + i:03d}"
        add_account(val)
        bulk_accounts.append(val)

    bulk_domains = []
    for i in range(n_domains):
        val = f"demo-scam-{100 + i:04d}.example"
        add_domain(val)
        bulk_domains.append(val)

    bulk_images = []
    for i in range(n_images):
        val = f"demo00000000{100 + i:04x}"
        add_image(val)
        bulk_images.append(val)

    # Wire deterministic 1/2/3-hop rings.
    for i, rid in enumerate(bulk_reports):
        p = bulk_phones[i % len(bulk_phones)]
        a = bulk_accounts[i % len(bulk_accounts)]
        add_edge("ScamReport", rid, "TARGETS_PHONE", "PhoneNumber", p)
        add_edge("ScamReport", rid, "TARGETS_ACCOUNT", "BankAccount", a)
        if i % 2 == 0:
            d = bulk_domains[i % len(bulk_domains)]
            add_edge("ScamReport", rid, "TARGETS_DOMAIN", "Domain", d)
        if i % 3 == 0:
            im = bulk_images[i % len(bulk_images)]
            add_edge("ScamReport", rid, "CONTAINS_IMAGE", "ImageHash", im)

    for i in range(len(bulk_reports), len(bulk_phones)):
        p = bulk_phones[i]
        a = bulk_accounts[rng.randrange(len(bulk_accounts))]
        rel = "USED_TO_RECEIVE" if i % 2 == 0 else "USES_ACCOUNT"
        add_edge("PhoneNumber", p, rel, "BankAccount", a)

    for i in range(len(bulk_reports), len(bulk_accounts)):
        a = bulk_accounts[i]
        peer = bulk_accounts[rng.randrange(len(bulk_reports))]
        add_edge("BankAccount", a, "MONEY_FLOW", "BankAccount", peer)

    for i in range(0, min(len(bulk_phones) - 1, 200), 2):
        add_edge("PhoneNumber", bulk_phones[i], "SHARED_CONTACT", "PhoneNumber", bulk_phones[i + 1])

    nodes_total = len(phones) + len(accounts) + len(domains) + len(images) + len(reports)
    return {
        "phones": phones,
        "accounts": accounts,
        "domains": domains,
        "images": images,
        "reports": reports,
        "edges": edges,
        "demo_ids": dict(DEMO_IDS),
        "summary": {
            "total_nodes": nodes_total,
            "total_edges": len(edges),
            "phones": len(phones),
            "accounts": len(accounts),
            "domains": len(domains),
            "images": len(images),
            "reports": len(reports),
        },
    }


def _find_shortest_hops_in_memory(data: Dict[str, Any], target_value: str, max_hops: int = 3) -> Optional[Tuple[int, List[str]]]:
    adj: Dict[str, List[str]] = {}
    node_meta: Dict[str, Tuple[str, str]] = {}
    for p in data["phones"]:
        nid = f"PhoneNumber:{p['value']}"
        node_meta[nid] = ("PhoneNumber", p["value"])
    for a in data["accounts"]:
        nid = f"BankAccount:{a['value']}"
        node_meta[nid] = ("BankAccount", a["value"])
    for d in data["domains"]:
        nid = f"Domain:{d['value']}"
        node_meta[nid] = ("Domain", d["value"])
    for im in data["images"]:
        nid = f"ImageHash:{im['value']}"
        node_meta[nid] = ("ImageHash", im["value"])
    for r in data["reports"]:
        nid = f"ScamReport:{r['report_id']}"
        node_meta[nid] = ("ScamReport", r["status"])
    for e in data["edges"]:
        s = f"{e['src_label']}:{e['src_key']}"
        t = f"{e['dst_label']}:{e['dst_key']}"
        adj.setdefault(s, []).append(t)
        adj.setdefault(t, []).append(s)

    starts = [nid for nid, (label, val) in node_meta.items() if label != "ScamReport" and val == target_value]
    if not starts:
        return None
    queue = deque((s, 0, [s]) for s in starts)
    visited = set(starts)
    while queue:
        cur, depth, path = queue.popleft()
        if depth >= max_hops:
            continue
        for nxt in adj.get(cur, ()):
            if nxt in visited:
                continue
            label, meta_val = node_meta.get(nxt, ("", ""))
            if label == "Reporter":
                continue
            if label == "ScamReport" and meta_val == "APPROVED":
                return depth + 1, path + [nxt]
            if label == "ScamReport":
                continue
            visited.add(nxt)
            queue.append((nxt, depth + 1, path + [nxt]))
    return None


def _seed_neo4j(data: Dict[str, Any], uri: str, user: str, password: str, database: Optional[str], wipe_demo: bool) -> Dict[str, int]:
    from neo4j import GraphDatabase

    driver = GraphDatabase.driver(uri, auth=(user, password))
    try:
        driver.verify_connectivity()
        session_kwargs = {"database": database} if database else {}
        with driver.session(**session_kwargs) as session:
            if wipe_demo:
                session.run("MATCH (n) WHERE n.demo_seed = true DETACH DELETE n")
            for stmt in (
                "CREATE CONSTRAINT unique_phone_val IF NOT EXISTS FOR (p:PhoneNumber) REQUIRE p.value IS UNIQUE",
                "CREATE CONSTRAINT unique_bank_val IF NOT EXISTS FOR (b:BankAccount) REQUIRE b.value IS UNIQUE",
                "CREATE CONSTRAINT unique_domain_val IF NOT EXISTS FOR (d:Domain) REQUIRE d.value IS UNIQUE",
                "CREATE CONSTRAINT unique_imghash_val IF NOT EXISTS FOR (i:ImageHash) REQUIRE i.value IS UNIQUE",
                "CREATE CONSTRAINT unique_report_id IF NOT EXISTS FOR (r:ScamReport) REQUIRE r.report_id IS UNIQUE",
            ):
                session.run(stmt)
            session.run(
                "UNWIND $rows AS row MERGE (n:PhoneNumber {value: row.value}) "
                "SET n.phone = row.phone, n.demo_seed = true",
                rows=data["phones"],
            )
            session.run(
                "UNWIND $rows AS row MERGE (n:BankAccount {value: row.value}) "
                "SET n.account_number = row.account_number, n.demo_seed = true",
                rows=data["accounts"],
            )
            session.run(
                "UNWIND $rows AS row MERGE (n:Domain {value: row.value}) SET n.demo_seed = true",
                rows=data["domains"],
            )
            session.run(
                "UNWIND $rows AS row MERGE (n:ImageHash {value: row.value}) SET n.demo_seed = true",
                rows=data["images"],
            )
            session.run(
                "UNWIND $rows AS row MERGE (n:ScamReport {report_id: row.report_id}) "
                "SET n.status = row.status, n.incident_type = row.incident_type, n.title = row.title, n.demo_seed = true",
                rows=data["reports"],
            )

            grouped_edges: Dict[Tuple[str, str, str], List[Dict[str, str]]] = {}
            for edge in data["edges"]:
                sig = (edge["src_label"], edge["rel"], edge["dst_label"])
                grouped_edges.setdefault(sig, []).append({"src": edge["src_key"], "dst": edge["dst_key"]})

            for (src_label, rel, dst_label), rows in grouped_edges.items():
                src_prop = "report_id" if src_label == "ScamReport" else "value"
                dst_prop = "report_id" if dst_label == "ScamReport" else "value"
                cypher = (
                    f"UNWIND $rows AS row "
                    f"MATCH (a:{src_label} {{{src_prop}: row.src}}) "
                    f"MATCH (b:{dst_label} {{{dst_prop}: row.dst}}) "
                    f"MERGE (a)-[r:{rel}]->(b) "
                    f"SET r.demo_seed = true"
                )
                session.run(cypher, rows=rows)

            total_nodes = session.run("MATCH (n) WHERE n.demo_seed = true RETURN count(n) AS c").single()["c"]
            total_edges = session.run("MATCH ()-[r]->() WHERE r.demo_seed = true RETURN count(r) AS c").single()["c"]
        return {"seeded_nodes": int(total_nodes), "seeded_edges": int(total_edges)}
    finally:
        driver.close()


def _parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Seed synthetic local demo graph (>= 1,000 nodes) into local Neo4j.")
    parser.add_argument("--uri", default=os.getenv("NEO4J_URI", "bolt://localhost:7687"))
    parser.add_argument("--user", default=os.getenv("NEO4J_USERNAME") or os.getenv("NEO4J_USER", "neo4j"))
    parser.add_argument("--password", default=os.getenv("NEO4J_PASSWORD", ""))
    parser.add_argument("--database", default=os.getenv("NEO4J_DATABASE") or None)
    parser.add_argument("--target-nodes", type=int, default=1250)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--confirm-local-demo", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--wipe-demo", action="store_true")
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = _parse_args(argv)
    if not args.dry_run:
        try:
            validate_local_demo_uri(args.uri, args.confirm_local_demo)
        except ValueError as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 2

    data = build_demo_graph_data(seed=args.seed, target_nodes=args.target_nodes)
    summary = data["summary"]
    print(f"Prepared synthetic demo graph: {summary['total_nodes']} nodes, {summary['total_edges']} edges")
    print(
        f"  PhoneNumber={summary['phones']} BankAccount={summary['accounts']} "
        f"Domain={summary['domains']} ImageHash={summary['images']} ScamReport={summary['reports']}"
    )
    for key in ("demo_1hop_phone", "demo_2hop_phone", "demo_3hop_phone", "demo_4hop_phone"):
        val = DEMO_IDS[key]
        found = _find_shortest_hops_in_memory(data, val, max_hops=3)
        status = f"{found[0]}-hop" if found else "not-reached-within-3-hops"
        print(f"  {key}: {status}")

    if args.dry_run:
        print("DRY-RUN complete: no Neo4j connection opened.")
        return 0

    counts = _seed_neo4j(data, args.uri, args.user, args.password, args.database, args.wipe_demo)
    print(f"Seeded local Neo4j successfully: demo nodes={counts['seeded_nodes']}, demo edges={counts['seeded_edges']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
