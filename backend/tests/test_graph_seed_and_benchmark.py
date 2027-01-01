import re
from unittest.mock import patch

import pytest

from scripts.benchmark_graph_3hop import run_benchmark
from scripts.seed_demo_graph import (
    DEMO_IDS,
    _find_shortest_hops_in_memory,
    build_demo_graph_data,
    main as seed_main,
    validate_local_demo_uri,
)


@pytest.mark.parametrize(
    "uri,confirm",
    [
        ("bolt://localhost:7687", False),
        ("neo4j+s://demo.databases.neo4j.io", True),
        ("neo4j+ssc://demo.databases.neo4j.io", True),
        ("bolt+s://localhost:7687", True),
        ("bolt+ssc://127.0.0.1:7687", True),
        ("bolt://smartguard-hcmus-api.onrender.com:7687", True),
        ("bolt://10.0.0.5:7687", True),
        ("bolt://example.com:7687", True),
        ("https://localhost:7473", True),
        ("", True),
        ("not-a-uri", True),
    ],
)
def test_seed_demo_graph_refuses_non_local_or_unconfirmed(uri, confirm):
    with pytest.raises(ValueError):
        validate_local_demo_uri(uri, confirm)
    assert seed_main(["--uri", uri] + (["--confirm-local-demo"] if confirm else [])) != 0


def test_seed_demo_graph_accepts_strict_loopback_with_confirm():
    for uri in ("bolt://localhost:7687", "bolt://127.0.0.1:7687", "neo4j://[::1]:7687"):
        validate_local_demo_uri(uri, True)


def test_seed_demo_graph_builds_over_1000_nodes_with_explicit_hops():
    data = build_demo_graph_data(seed=42, target_nodes=1250)
    assert data["summary"]["total_nodes"] >= 1200
    assert data["summary"]["total_edges"] >= 1000

    # All phone numbers & bank accounts strictly synthetic.
    for phone in data["phones"]:
        assert re.fullmatch(r"0900000\d{3}", phone["value"]), phone["value"]
    for acc in data["accounts"]:
        assert re.fullmatch(r"190000000\d{3}", acc["value"]), acc["value"]

    assert _find_shortest_hops_in_memory(data, DEMO_IDS["demo_1hop_phone"], max_hops=3)[0] == 1
    assert _find_shortest_hops_in_memory(data, DEMO_IDS["demo_2hop_phone"], max_hops=3)[0] == 2
    assert _find_shortest_hops_in_memory(data, DEMO_IDS["demo_3hop_phone"], max_hops=3)[0] == 3
    assert _find_shortest_hops_in_memory(data, DEMO_IDS["demo_4hop_phone"], max_hops=3) is None

    # Idempotent: same seed yields exact same output.
    data2 = build_demo_graph_data(seed=42, target_nodes=1250)
    assert data["summary"] == data2["summary"]


def test_seed_dry_run_never_opens_neo4j():
    with patch("neo4j.GraphDatabase.driver", side_effect=AssertionError("must not open Neo4j")):
        assert seed_main(["--dry-run"]) == 0


def test_benchmark_graph_3hop_in_memory_runs_200_plus_queries():
    stats = run_benchmark(iterations=220, in_memory=True)
    assert "IN-MEMORY MOCK" in stats["mode"]
    assert stats["iterations"] == 220
    assert stats["nodes"] >= 1200
    assert stats["p95_ms"] < 500.0
    assert stats["p50_ms"] <= stats["p95_ms"] <= stats["p99_ms"] <= stats["max_ms"]
    assert stats["machine"]["python"]
    assert stats["machine"]["ram"]
