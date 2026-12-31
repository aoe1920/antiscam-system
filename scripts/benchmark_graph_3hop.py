import argparse
import ctypes
import os
import platform
import random
import statistics
import sys
import time
from collections import deque
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.seed_demo_graph import DEMO_IDS, build_demo_graph_data


def _percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = (len(ordered) - 1) * (pct / 100.0)
    lo = int(idx)
    hi = min(len(ordered) - 1, lo + 1)
    frac = idx - lo
    return ordered[lo] * (1.0 - frac) + ordered[hi] * frac


def _total_ram_gb() -> str:
    try:
        if os.name == "nt":
            class _MemStatus(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]
            stat = _MemStatus()
            stat.dwLength = ctypes.sizeof(_MemStatus)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat))
            return f"{stat.ullTotalPhys / (1024 ** 3):.1f} GiB"
        pages = os.sysconf("SC_PHYS_PAGES")
        page_size = os.sysconf("SC_PAGE_SIZE")
        return f"{(pages * page_size) / (1024 ** 3):.1f} GiB"
    except Exception:
        return "unknown"


def _mask_label(label: str) -> str:
    if label.startswith("demo_"):
        return label
    if len(label) <= 4:
        return "***"
    return f"{label[:4]}***{label[-2:]}"


def _build_in_memory_index(data: Dict[str, Any]) -> Tuple[Dict[str, List[str]], Dict[str, Tuple[str, str]], Dict[str, List[str]]]:
    adj: Dict[str, List[str]] = {}
    node_meta: Dict[str, Tuple[str, str]] = {}
    value_to_nodes: Dict[str, List[str]] = {}

    for group, label, key_field, status_field in (
        ("phones", "PhoneNumber", "value", None),
        ("accounts", "BankAccount", "value", None),
        ("domains", "Domain", "value", None),
        ("images", "ImageHash", "value", None),
        ("reports", "ScamReport", "report_id", "status"),
    ):
        for item in data[group]:
            val = item[key_field]
            nid = f"{label}:{val}"
            meta_val = item[status_field] if status_field else val
            node_meta[nid] = (label, meta_val)
            if label != "ScamReport":
                value_to_nodes.setdefault(val, []).append(nid)

    for edge in data["edges"]:
        s = f"{edge['src_label']}:{edge['src_key']}"
        t = f"{edge['dst_label']}:{edge['dst_key']}"
        adj.setdefault(s, []).append(t)
        adj.setdefault(t, []).append(s)

    return adj, node_meta, value_to_nodes


def _bfs_3hop(
    adj: Dict[str, List[str]],
    node_meta: Dict[str, Tuple[str, str]],
    value_to_nodes: Dict[str, List[str]],
    target_value: str,
    max_hops: int = 3,
) -> Optional[int]:
    starts = value_to_nodes.get(target_value)
    if not starts:
        return None
    queue = deque((s, 0) for s in starts)
    visited = set(starts)
    while queue:
        cur, depth = queue.popleft()
        if depth >= max_hops:
            continue
        for nxt in adj.get(cur, ()):
            if nxt in visited:
                continue
            label, meta_val = node_meta.get(nxt, ("", ""))
            if label == "Reporter":
                continue
            if label == "ScamReport":
                if meta_val == "APPROVED":
                    return depth + 1
                continue
            visited.add(nxt)
            queue.append((nxt, depth + 1))
    return None


def _build_query_mix(data: Dict[str, Any], iterations: int, seed: int = 42) -> List[Tuple[str, str]]:
    rng = random.Random(seed)
    pool: List[Tuple[str, str]] = [
        ("demo_1hop_phone", DEMO_IDS["demo_1hop_phone"]),
        ("demo_2hop_phone", DEMO_IDS["demo_2hop_phone"]),
        ("demo_3hop_phone", DEMO_IDS["demo_3hop_phone"]),
        ("demo_4hop_phone", DEMO_IDS["demo_4hop_phone"]),
    ]
    for i, item in enumerate(data["phones"][10:110]):
        pool.append((f"demo_phone_sample_{i}", item["value"]))
    for i, item in enumerate(data["accounts"][10:110]):
        pool.append((f"demo_account_sample_{i}", item["value"]))
    for i in range(20):
        pool.append((f"demo_miss_{i}", f"0900999{i:03d}"))
    return [rng.choice(pool) for _ in range(iterations)]


def run_benchmark(
    iterations: int = 250,
    in_memory: bool = True,
    uri: Optional[str] = None,
    user: str = "neo4j",
    password: str = "",
    database: Optional[str] = None,
    target_nodes: int = 1250,
) -> Dict[str, Any]:
    if iterations < 200:
        raise ValueError("iterations must be >= 200")
    data = build_demo_graph_data(seed=42, target_nodes=target_nodes)
    queries = _build_query_mix(data, iterations=iterations)
    latencies_ms: List[float] = []
    hits = 0

    if in_memory:
        adj, node_meta, value_to_nodes = _build_in_memory_index(data)
        for _, value in queries:
            t0 = time.perf_counter()
            depth = _bfs_3hop(adj, node_meta, value_to_nodes, value, max_hops=3)
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)
            if depth is not None:
                hits += 1
        mode = "IN-MEMORY MOCK (not a live Neo4j server)"
    else:
        from neo4j import GraphDatabase
        from backend.app.services.graph_service import GraphService

        if not uri:
            raise ValueError("uri is required when not running --in-memory")
        driver = GraphDatabase.driver(uri, auth=(user, password))
        try:
            driver.verify_connectivity()
            session_kwargs = {"database": database} if database else {}
            with driver.session(**session_kwargs) as session:
                for _, value in queries:
                    t0 = time.perf_counter()
                    rec = session.run(GraphService.CYPHER_SHORTEST_PATH, value=value).single()
                    latencies_ms.append((time.perf_counter() - t0) * 1000.0)
                    if rec is not None and rec["depth"] is not None:
                        hits += 1
        finally:
            driver.close()
        mode = f"LIVE NEO4J ({uri})"

    stats = {
        "mode": mode,
        "iterations": iterations,
        "hits": hits,
        "nodes": data["summary"]["total_nodes"],
        "edges": data["summary"]["total_edges"],
        "p50_ms": round(_percentile(latencies_ms, 50), 3),
        "p95_ms": round(_percentile(latencies_ms, 95), 3),
        "p99_ms": round(_percentile(latencies_ms, 99), 3),
        "max_ms": round(max(latencies_ms), 3),
        "mean_ms": round(statistics.mean(latencies_ms), 3),
        "machine": {
            "os": f"{platform.system()} {platform.release()}",
            "cpu": platform.processor() or platform.machine(),
            "cpu_count": os.cpu_count(),
            "ram": _total_ram_gb(),
            "python": platform.python_version(),
        },
        "sample_labels": [_mask_label(label) for label, _ in queries[:4]],
    }
    return stats


def _parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Benchmark 3-hop graph shortest-path queries (>= 200 runs).")
    parser.add_argument("--in-memory", action="store_true", help="Run synthetic in-memory BFS mock instead of live Neo4j.")
    parser.add_argument("--uri", default=os.getenv("NEO4J_URI", "bolt://localhost:7687"))
    parser.add_argument("--user", default=os.getenv("NEO4J_USERNAME") or os.getenv("NEO4J_USER", "neo4j"))
    parser.add_argument("--password", default=os.getenv("NEO4J_PASSWORD", ""))
    parser.add_argument("--database", default=os.getenv("NEO4J_DATABASE") or None)
    parser.add_argument("--iterations", type=int, default=250)
    parser.add_argument("--target-nodes", type=int, default=1250)
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = _parse_args(argv)
    use_in_memory = bool(args.in_memory)
    stats = run_benchmark(
        iterations=args.iterations,
        in_memory=use_in_memory,
        uri=None if use_in_memory else args.uri,
        user=args.user,
        password=args.password,
        database=args.database,
        target_nodes=args.target_nodes,
    )
    print(f"[MODE: {stats['mode']}]")
    print(f"Graph size: {stats['nodes']} nodes, {stats['edges']} edges")
    print(f"Queries: {stats['iterations']} (hits={stats['hits']}, samples={stats['sample_labels']})")
    print(
        f"Latency (ms): p50={stats['p50_ms']} p95={stats['p95_ms']} "
        f"p99={stats['p99_ms']} max={stats['max_ms']} mean={stats['mean_ms']}"
    )
    m = stats["machine"]
    print(f"Machine: OS={m['os']} | CPU={m['cpu']} ({m['cpu_count']} cores) | RAM={m['ram']} | Python={m['python']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
