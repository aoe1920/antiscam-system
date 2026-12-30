from contextlib import contextmanager
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import verification
from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import HotLookupCache
from backend.app.main import app
from backend.app.services import graph_service
from backend.app.services.graph_service import GraphService

client = TestClient(app)

PHONE = "0944000701"
CLEAN = (0.0, 0, None)


class FakeGraph:
    def __init__(self):
        self.up = True
        self.record = None
        self.asked = 0

    @contextmanager
    def session(self, **_):
        self.asked += 1
        if not self.up:
            raise ConnectionError("lost")
        yield self

    def run(self, *_, **__):
        return SimpleNamespace(single=lambda: self.record)


class FakeDatabase:
    def __init__(self):
        self.up = True
        self.blacklist = set()
        self.asked = 0

    @contextmanager
    def connection(self, *_, **__):
        self.asked += 1
        if not self.up:
            raise ConnectionError("lost")
        yield self

    @contextmanager
    def cursor(self):
        yield self

    def execute(self, sql, params):
        self.found = "phone_numbers" in sql and params[0] in self.blacklist

    def fetchone(self):
        return (1,) if self.found else None


@pytest.fixture
def graph(monkeypatch):
    monkeypatch.setattr(graph_service, "is_neo4j_configured", lambda: True, raising=False)
    monkeypatch.setattr(GraphService, "OFFLINE_REGISTRY", {})
    HotLookupCache.clear()
    yield FakeGraph()
    HotLookupCache.clear()


@pytest.fixture
def postgres(monkeypatch):
    fake = FakeDatabase()
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", fake.connection)
    return fake


@pytest.mark.parametrize("depth, penalty", [(1, 100.0), (2, 80.0), (3, 50.0)])
def test_linked_number_is_found_as_soon_as_the_graph_is_back(graph, postgres, depth, penalty):
    graph.record = {"depth": depth, "reason": "Báo cáo đã duyệt"}
    graph.up = False
    assert GraphService(graph).query_entity_risk(PHONE) == CLEAN
    graph.up = True
    assert GraphService(graph).query_entity_risk(PHONE) == (penalty, depth, "Báo cáo đã duyệt")


@pytest.mark.parametrize("depth, penalty", [(1, 100.0), (2, 80.0), (3, 50.0)])
def test_linked_number_is_found_once_a_missing_connection_is_made(graph, postgres, depth, penalty):
    graph.record = {"depth": depth, "reason": "Báo cáo đã duyệt"}
    assert GraphService(None).query_entity_risk(PHONE) == CLEAN
    assert GraphService(graph).query_entity_risk(PHONE) == (penalty, depth, "Báo cáo đã duyệt")


@pytest.mark.parametrize("connected", [True, False])
def test_second_check_warns_and_offers_sos_after_the_graph_recovers(graph, monkeypatch, connected):
    def _check():
        res = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": PHONE})
        return res.json()["data"]

    graph.record = {"depth": 1, "reason": "Báo cáo đã duyệt"}
    graph.up = False
    monkeypatch.setattr(verification, "get_neo4j_driver", lambda: graph if connected or graph.up else None)
    assert _check()["risk_level"] == "SAFE"
    graph.up = True
    result = _check()
    assert (result["risk_level"], result["trigger_sos"]) == ("CRITICAL", True)


@pytest.mark.parametrize("connected", [True, False])
def test_blacklisted_number_warns_on_the_first_check_without_the_graph(graph, postgres, connected):
    postgres.blacklist.add(PHONE)
    graph.up = False
    penalty, depth, reason = GraphService(graph if connected else None).query_entity_risk(PHONE)
    assert (penalty, depth) == (100.0, 1)
    assert "danh sách đen" in reason


def test_blacklisted_number_warns_while_the_graph_has_no_link_for_it_yet(graph, postgres):
    postgres.blacklist.add(PHONE)
    graph.record = {"depth": None, "reason": None}
    assert GraphService(graph).query_entity_risk(PHONE)[:2] == (100.0, 1)


def test_nothing_is_remembered_while_both_stores_are_down(graph, postgres):
    graph.up = postgres.up = False
    assert GraphService(graph).query_entity_risk(PHONE) == CLEAN
    assert HotLookupCache.get(f"graph_risk:{PHONE}") == (False, None)
    assert HotLookupCache.get(f"pg_blacklist:{PHONE}") == (False, None)
    postgres.up = True
    postgres.blacklist.add(PHONE)
    assert GraphService(graph).query_entity_risk(PHONE)[:2] == (100.0, 1)


def test_clean_answer_is_not_remembered_while_the_blacklist_is_unreachable(graph, postgres):
    postgres.up = False
    assert GraphService(graph).query_entity_risk(PHONE) == CLEAN
    postgres.up = True
    postgres.blacklist.add(PHONE)
    assert GraphService(graph).query_entity_risk(PHONE)[:2] == (100.0, 1)


@pytest.mark.parametrize("record", [None, {"depth": None, "reason": None}])
def test_clean_number_is_remembered_for_two_minutes_when_both_stores_answer(graph, postgres, monkeypatch, record):
    kept = {}
    original = HotLookupCache.set
    monkeypatch.setattr(
        HotLookupCache, "set", lambda key, value, ttl_sec: kept.update({key: ttl_sec}) or original(key, value, ttl_sec)
    )
    graph.record = record
    assert GraphService(graph).query_entity_risk(PHONE) == CLEAN
    assert GraphService(graph).query_entity_risk(PHONE) == CLEAN
    assert (graph.asked, postgres.asked) == (1, 1)
    assert kept[f"graph_risk:{PHONE}"] == 120


def test_clean_number_is_remembered_on_a_machine_without_a_graph(graph, postgres, monkeypatch):
    monkeypatch.setattr(graph_service, "is_neo4j_configured", lambda: False, raising=False)
    assert GraphService(None).query_entity_risk(PHONE) == CLEAN
    assert HotLookupCache.get(f"graph_risk:{PHONE}") == (True, [0.0, 0, None])
