import os
import re
import threading
import time
from contextlib import contextmanager
from io import BytesIO
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api.v1.endpoints import admin, disputes, verification
from backend.app.api.v1.endpoints.disputes import DISPUTE_STORE
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.core import database, pg_store
from backend.app.core.config import Settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import HotLookupCache
from backend.app.main import app
from backend.app.services import repositories
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import AuditRepository, OutboxSyncService
from backend.tests.photos import id_photos

client = TestClient(app)


class FakeServer:
    def __init__(self):
        self.up = False
        self.now = 1000.0
        self.attempts = 0
        self.closed = 0
        self.gate = None
        self.started = threading.Event()

    def driver(self, uri, **_):
        self.attempts += 1
        self.started.set()
        return self

    def verify_connectivity(self):
        if self.gate is not None:
            self.gate.wait(5)
        if not self.up:
            raise ConnectionError("unreachable")

    def close(self):
        self.closed += 1


@pytest.fixture
def server(monkeypatch):
    fake = FakeServer()
    monkeypatch.setattr(database, "os", SimpleNamespace(getenv=lambda *_: None))
    monkeypatch.setattr(database, "GraphDatabase", fake)
    monkeypatch.setattr(database, "settings", Settings(_env_file=None, NEO4J_URI="bolt://graph.test:7687"))
    monkeypatch.setattr(database, "time", SimpleNamespace(monotonic=lambda: fake.now), raising=False)
    monkeypatch.setattr(database, "_neo4j_driver", None)
    monkeypatch.setattr(database, "_neo4j_retry_at", 0.0, raising=False)
    monkeypatch.setattr(database, "_neo4j_checked_uri", None, raising=False)
    return fake


def test_next_call_reconnects_once_the_wait_is_over(server):
    assert database.get_neo4j_driver() is None
    server.up = True
    server.now += 29
    assert database.get_neo4j_driver() is None
    server.now += 1
    assert database.get_neo4j_driver() is server
    assert database.get_neo4j_driver() is server
    assert server.attempts == 2


def test_calls_during_the_wait_return_at_once_without_a_new_attempt(server):
    assert database.get_neo4j_driver() is None
    started = time.perf_counter()
    assert [database.get_neo4j_driver() for _ in range(100)] == [None] * 100
    assert (time.perf_counter() - started) / 100 < 0.01
    assert server.attempts == 1
    assert server.closed == 1


def test_simultaneous_calls_share_one_attempt_and_nobody_else_waits(server):
    server.gate = threading.Event()
    first = threading.Thread(target=database.get_neo4j_driver)
    first.start()
    assert server.started.wait(5)

    waits = []

    def _call():
        started = time.perf_counter()
        assert database.get_neo4j_driver() is None
        waits.append(time.perf_counter() - started)

    others = [threading.Thread(target=_call) for _ in range(20)]
    for thread in others:
        thread.start()
    for thread in others:
        thread.join(2)
    assert first.is_alive()
    server.gate.set()
    first.join(2)

    assert len(waits) == 20 and sum(waits) / 20 < 0.01
    assert server.attempts == 1


def test_only_an_explicit_address_counts_as_configured(server, monkeypatch):
    assert database.is_neo4j_configured() is True
    monkeypatch.delenv("NEO4J_URI", raising=False)
    monkeypatch.setattr(database, "settings", Settings(_env_file=None))
    assert database.is_neo4j_configured() is False
    assert database.get_neo4j_driver() is None
    server.now += 3600
    assert database.get_neo4j_driver() is None
    assert server.attempts == 1


def test_test_runs_never_open_a_connection(server, monkeypatch):
    monkeypatch.setattr(database, "os", os)
    assert database.get_neo4j_driver() is None
    assert database.is_neo4j_configured() is False
    assert server.attempts == 0


class FakeGraph:
    def __init__(self):
        self.up = True
        self.fail_on_consume = False
        self.reports = {}
        self.entities = {}
        self.edges = set()
        self.row_counts = []

    @contextmanager
    def session(self, **_):
        yield self

    def run(self, cypher, **params):
        if not self.up and not self.fail_on_consume:
            raise ConnectionError("lost")
        record = None
        if "shortestPath" in cypher:
            if params["value"] in self.entities:
                record = {"depth": 1 if self.flagged(params["value"]) else None, "reason": "Báo cáo đã duyệt"}
        elif not self.up:
            pass
        elif "DISPUTED_CLEARED" in cypher:
            if params["report_id"] in self.reports:
                self.reports[params["report_id"]] = "DISPUTED_CLEARED"
        else:
            rel = re.search(r"\[:(\w+)\]", cypher).group(1)
            rows = params.get("rows") or [params]
            self.row_counts.append(len(rows))
            for row in rows:
                self.reports[row["report_id"]] = "APPROVED"
                self.entities[row["val"]] = "CRITICAL"
                self.edges.add((row["report_id"], rel, row["val"]))
        return SimpleNamespace(single=lambda: record, consume=self._consume)

    def _consume(self):
        if not self.up:
            raise ConnectionError("lost")

    def flagged(self, value):
        return any(v == value and self.reports[r] == "APPROVED" for r, _, v in self.edges)


@pytest.fixture
def graph(monkeypatch):
    fake = FakeGraph()
    for module in (admin, disputes, verification):
        monkeypatch.setattr(module, "get_neo4j_driver", lambda: fake if fake.up or fake.fail_on_consume else None)
    monkeypatch.setattr(repositories, "is_neo4j_configured", lambda: True, raising=False)
    monkeypatch.setattr(OutboxSyncService, "OUTBOX_QUEUE", {})
    monkeypatch.setattr(GraphService, "OFFLINE_REGISTRY", {})
    HotLookupCache.clear()
    yield fake
    HotLookupCache.clear()


def _png():
    buf = BytesIO()
    Image.new("RGB", (40, 40), color=(30, 120, 90)).save(buf, format="PNG")
    return buf.getvalue()


def _report(phone):
    res = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "phone_number",
            "entity_value": phone,
            "incident_type": "DEPOSIT_SCAM",
            "description": "Lừa chuyển khoản đặt cọc",
        },
        files={"evidence_image": ("receipt.png", _png(), "image/png")},
    )
    assert res.status_code == 201
    return res.json()["data"]["report_id"]


def _approve(report_id, **extra):
    res = client.post(f"/api/v1/admin/reports/{report_id}/moderate", json={"decision": "APPROVED", **extra})
    assert res.status_code == 200
    return res.json()["data"]


def _accept_dispute(report_id):
    res = client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": report_id,
            "applicant_name": "Người Khiếu Nại",
            "applicant_phone": "0900000399",
            "citizen_id": "079200012345",
            "reason": "Đây là số của tôi, đề nghị gỡ cảnh báo",
        },
        files=id_photos(),
    )
    assert res.status_code == 201
    dispute_id = res.json()["data"]["dispute_id"]
    res = client.post(f"/api/v1/admin/disputes/{dispute_id}/resolve", json={"decision": "ACCEPTED"})
    assert res.status_code == 200
    return res.json()["data"]


def _retry(**params):
    res = client.post("/api/v1/admin/outbox/retry", params=params)
    assert res.status_code == 200
    return res.json()


def _level(phone):
    res = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": phone})
    return res.json()["data"]["risk_level"]


def _stored(store, key, value):
    return next(item for item in store if item[key] == value)


def _row(report_id, phone, status="APPROVED"):
    return {
        "report_id": report_id,
        "entity_type": "phone_number",
        "entity_value": phone,
        "incident_type": "DEPOSIT_SCAM",
        "description": "Lừa chuyển khoản đặt cọc",
        "status": status,
        "sync_status": "SYNCED",
        "evidence_phash": None,
    }


def test_approval_during_an_outage_is_kept_as_failed_and_still_warns(graph, monkeypatch):
    phone = "0900000401"
    saved, synced = [], []
    monkeypatch.setattr(
        SupabasePgStore, "update_report_moderation", classmethod(lambda cls, **kwargs: saved.append(kwargs))
    )
    monkeypatch.setattr(
        SupabasePgStore, "update_sync_status", classmethod(lambda cls, ids, status, disputes=False: synced.append(status))
    )
    report_id = _report(phone)
    assert _level(phone) == "SAFE"

    graph.up = False
    assert _approve(report_id)["sync_status"] == "FAILED"
    assert _stored(REPORT_STORE, "report_id", report_id)["status"] == "APPROVED"
    assert (saved[0]["decision"], saved[0]["sync_status"]) == ("APPROVED", "PENDING")
    assert synced == ["FAILED"]
    assert _level(phone) == "CRITICAL"

    GraphService.OFFLINE_REGISTRY.clear()
    HotLookupCache.clear()
    monkeypatch.setattr(
        SupabasePgStore,
        "find_blacklisted_entity",
        classmethod(lambda cls, value: "Nằm trong danh sách đen" if value == phone else None),
    )
    assert _level(phone) == "CRITICAL"


def test_approval_that_breaks_while_writing_is_not_reported_as_synced(graph):
    report_id = _report("0900000402")
    graph.up, graph.fail_on_consume = False, True
    assert _approve(report_id)["sync_status"] == "FAILED"
    assert _level("0900000402") == "CRITICAL"


def test_approval_with_a_healthy_graph_is_synced(graph):
    report_id = _report("0900000403")
    assert _approve(report_id)["sync_status"] == "SYNCED"
    assert graph.edges == {(report_id, "TARGETS_PHONE", "0900000403")}
    assert _retry()["data"]["retried_count"] == 0


def test_dispute_accepted_during_an_outage_clears_the_warning_and_syncs_later(graph):
    phone = "0900000404"
    report_id = _report(phone)
    graph.up = False
    _approve(report_id)
    dispute = _accept_dispute(report_id)
    assert dispute["sync_status"] == "FAILED"
    assert _level(phone) == "SAFE"

    graph.up = True
    result = _retry()
    assert result["success"] is True
    assert result["data"]["failed_count"] == 0
    assert _stored(REPORT_STORE, "report_id", report_id)["sync_status"] == "SYNCED"
    assert _stored(DISPUTE_STORE, "dispute_id", dispute["dispute_id"])["sync_status"] == "SYNCED"
    assert not graph.flagged(phone)
    assert _level(phone) == "SAFE"
    assert _retry()["data"]["retried_count"] == 0


def test_dispute_on_an_already_synced_report_is_cleared_in_the_graph_after_the_outage(graph):
    phone, other = "0900000405", "0900000406"
    report_id, other_id = _report(phone), _report(other)
    _approve(report_id)
    graph.up = False
    _approve(other_id)
    dispute = _accept_dispute(report_id)
    assert dispute["sync_status"] == "FAILED"
    assert graph.flagged(phone)

    graph.up = True
    data = _retry()["data"]
    assert {(i["id"], i["type"], i["sync_status"]) for i in data["items"]} == {
        (report_id, "DISPUTE_ACCEPTED", "SYNCED"),
        (other_id, "REPORT_APPROVAL", "SYNCED"),
    }
    assert not graph.flagged(phone) and graph.flagged(other)
    assert (_level(phone), _level(other)) == ("SAFE", "CRITICAL")


def test_failed_dispute_is_found_again_in_the_database_after_a_restart(graph, monkeypatch):
    phone = "0900000407"
    graph.reports["r-1"] = "APPROVED"
    graph.entities[phone] = "CRITICAL"
    graph.edges.add(("r-1", "TARGETS_PHONE", phone))
    saved = []
    monkeypatch.setattr(
        SupabasePgStore,
        "list_unsynced_accepted_disputes",
        classmethod(lambda cls, include_synced=False: [_row("r-1", phone, "DISPUTED")]),
        raising=False,
    )
    monkeypatch.setattr(
        SupabasePgStore,
        "update_sync_status",
        classmethod(lambda cls, ids, status, disputes=False: saved.append((ids, status, disputes))),
        raising=False,
    )
    assert _level(phone) == "CRITICAL"
    assert _retry()["data"]["synced_count"] == 1
    assert saved == [(["r-1"], "SYNCED", True)]
    assert _level(phone) == "SAFE"


def test_rejected_report_is_not_pushed_by_a_later_retry(graph):
    phone = "0900000408"
    report_id = _report(phone)
    graph.up = False
    _approve(report_id)
    client.post(f"/api/v1/admin/reports/{report_id}/moderate", json={"decision": "REJECTED"})
    graph.up = True
    assert _retry(force_all=True)["data"]["retried_count"] == 0
    assert not graph.flagged(phone)


def test_full_resync_restores_old_reports_in_batches_and_can_run_twice(graph, monkeypatch):
    rows = [_row(f"r-{i}", f"0944{i:06d}") for i in range(250)]
    asked = []

    def _approved(cls, include_synced=False):
        asked.append(include_synced)
        return [dict(r) for r in rows] if include_synced else []

    monkeypatch.setattr(SupabasePgStore, "list_unsynced_approved_reports", classmethod(_approved))
    assert _retry()["data"]["retried_count"] == 0

    first = _retry(force_all=True)
    assert (first["data"]["synced_count"], first["data"]["failed_count"]) == (250, 0)
    assert graph.row_counts == [100, 100, 50]
    size = (len(graph.reports), len(graph.entities), len(graph.edges))
    assert size == (250, 250, 250)

    assert _retry(force_all=True)["data"]["synced_count"] == 250
    assert (len(graph.reports), len(graph.entities), len(graph.edges)) == size
    assert asked == [False, True, True]

    entry = AuditRepository.LOGS[0]
    assert entry["action"] == "RETRY_OUTBOX"
    assert entry["new_values"] == {"force_all": True, "retried": 250, "synced": 250, "failed": 0}


def test_full_resync_is_for_admins_only(graph, monkeypatch):
    login = client.post("/api/v1/auth/login", json={"phone": "0912345678", "password": "Password123@"}).json()
    headers = {"Authorization": f"Bearer {login['data']['access_token']}"}
    assert client.post("/api/v1/admin/outbox/retry?force_all=true", headers=headers).status_code == 403
    monkeypatch.setattr(admin.settings, "APP_ENV", "production")
    assert client.post("/api/v1/admin/outbox/retry?force_all=true").status_code == 401


@pytest.mark.parametrize("breaks_while_writing", [False, True])
def test_full_resync_reports_failures_while_the_graph_is_down(graph, monkeypatch, breaks_while_writing):
    graph.up, graph.fail_on_consume = False, breaks_while_writing
    rows = [_row(f"r-{i}", f"0944{i:06d}") for i in range(150)]
    monkeypatch.setattr(
        SupabasePgStore,
        "list_unsynced_approved_reports",
        classmethod(lambda cls, include_synced=False: [dict(r) for r in rows]),
    )
    monkeypatch.setattr(
        SupabasePgStore,
        "list_unsynced_accepted_disputes",
        classmethod(lambda cls, include_synced=False: [_row(f"d-{i}", f"0900001{i:03d}", "DISPUTED") for i in range(3)]),
        raising=False,
    )
    result = _retry(force_all=True)
    assert result["success"] is False
    data = result["data"]
    assert (data["retried_count"], data["synced_count"], data["failed_count"]) == (153, 0, 153)
    assert {item["sync_status"] for item in data["items"]} == {"FAILED"}
    assert AuditRepository.LOGS[0]["new_values"]["failed"] == 153


def test_outbox_queries_send_matching_placeholders(monkeypatch):
    sent = []

    class _Cursor:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def cursor(self):
            return self

        def execute(self, sql, params=()):
            sent.append((sql, params))

        def fetchall(self):
            return [{**_row("r-1", "0900000409"), "title": "[DEPOSIT_SCAM] 0900000409", "incident_code": None}]

    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", lambda *_, **__: _Cursor())

    assert SupabasePgStore.list_unsynced_approved_reports()[0]["report_id"] == "r-1"
    assert "'APPROVED'" in sent[-1][0] and "'FAILED'" in sent[-1][0]
    SupabasePgStore.list_unsynced_approved_reports(include_synced=True)
    assert "'APPROVED'" in sent[-1][0] and "'FAILED'" not in sent[-1][0]
    SupabasePgStore.list_unsynced_accepted_disputes()
    assert "'ACCEPTED'" in sent[-1][0] and "'FAILED'" in sent[-1][0]
    SupabasePgStore.list_unsynced_accepted_disputes(include_synced=True)
    assert "'ACCEPTED'" in sent[-1][0] and "'FAILED'" not in sent[-1][0]

    sent.clear()
    known = "11111111-1111-1111-1111-111111111111"
    SupabasePgStore.update_sync_status([known, "rep_local"], "SYNCED", disputes=True)
    assert [params for _, params in sent] == [("SYNCED", [known])] * 2
    assert all(sql.count("%s") == 2 for sql, _ in sent)
    assert "scam_reports" in sent[0][0] and "disputes" in sent[1][0]
