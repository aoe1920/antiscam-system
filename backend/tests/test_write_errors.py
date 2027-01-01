import copy
from contextlib import contextmanager
from io import BytesIO
from types import SimpleNamespace

import psycopg
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api.v1.endpoints import admin, disputes
from backend.app.api.v1.endpoints.disputes import DISPUTE_STORE
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.api.v1.endpoints.sos import GUARDIAN_LINKS, REGIONAL_ALERTS
from backend.app.core import account_status, pg_store
from backend.app.core.account_status import USER_STORE
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import HotLookupCache
from backend.app.core.security import create_access_token, hash_password
from backend.app.main import app
from backend.app.services import repositories
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import (
    AuditRepository,
    BankRepository,
    ConfigRepository,
    LookupRepository,
    OutboxSyncService,
)
from backend.app.services.reputation_service import ReputationService
from backend.tests.photos import id_photos

client = TestClient(app)

USER, GUARDIAN, NEW_GUARDIAN, STORED_USER, NUMBER = (f"090000080{n}" for n in range(1, 6))
REPORT, OFFICIAL_REPORT, STORED_REPORT, DISPUTE, STORED_DISPUTE = (f"{n}{n}111111-1111-4111-8111-111111111111" for n in "12345")
PASSWORD = "MatKhau123@"
BUSY = (503, "DATABASE_UNAVAILABLE")


class _Database:
    """Remembers what was written, and forgets a transaction that fails halfway."""

    def __init__(self):
        self.writes = []
        self.rows = {}
        self.row_exists = True
        self.down = False
        self.broken = None
        self.error = psycopg.OperationalError
        self.refused = 0

    def connect(self, dsn, row_factory=None, **_):
        if self.down:
            raise psycopg.OperationalError("connection refused")
        return _Connection(self)

    def saved(self, text):
        return [params for sql, params in self.writes if text in sql]

    def answer(self, sql, params):
        if not sql.startswith("SELECT"):
            self.writes.append((sql, params))
        for text, rows in self.rows.items():
            if text in sql:
                return rows
        if sql.startswith("INSERT INTO scam_reports"):
            return [(params[0],)]
        if sql.startswith("INSERT"):
            return [("00000000-0000-4000-8000-000000000000",)]
        if sql.startswith("SELECT id::text FROM"):
            return [("known",)]
        if not self.row_exists:
            return []
        if sql.startswith("UPDATE scam_reports"):
            return [("phone_number", NUMBER)]
        if sql.startswith("UPDATE disputes"):
            return [(REPORT,)]
        if sql.startswith("UPDATE family_guardians"):
            return [{"guardian_phone": GUARDIAN, "is_confirmed": True}]
        if sql.startswith("UPDATE users"):
            return [_account(params[-1], status=params[0])]
        return [("known",)] if sql.startswith("DELETE FROM family_guardians") else []


class _Connection:
    def __init__(self, database):
        self.database = database
        self.rows = []

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def cursor(self):
        return self

    @contextmanager
    def transaction(self):
        written = len(self.database.writes)
        try:
            yield
        except Exception:
            del self.database.writes[written:]
            raise

    def execute(self, sql, params=()):
        assert sql.count("%s") == len(params)
        text = " ".join(sql.split())
        if self.database.broken and self.database.broken in f"{text} {params}":
            self.database.refused += 1
            raise self.database.error("refused")
        self.rows = self.database.answer(text, params)

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return self.rows


class _Graph:
    def __init__(self):
        self.up = True
        self.writes = []

    @contextmanager
    def session(self, **_):
        yield self

    def run(self, cypher, **params):
        if not self.up:
            raise ConnectionError("lost")
        self.writes.append(params)
        return SimpleNamespace(consume=lambda: None)


def _account(phone, **changes):
    return {
        "user_id": f"id-{phone}",
        "full_name": "Người Dùng",
        "phone": phone,
        "email": None,
        "hashed_password": hash_password(PASSWORD),
        "role": "user",
        "status": "active",
        "suspended_until": None,
        "created_at": "2026-12-01T00:00:00+00:00",
        **changes,
    }


def _report_row(report_id, entity_type="phone_number", value=NUMBER, status="PENDING_VERIFICATION"):
    return {
        "report_id": report_id,
        "reporter_id": GUARDIAN,
        "entity_type": entity_type,
        "entity_value": value,
        "incident_type": "DEPOSIT_SCAM",
        "description": "Lừa chuyển khoản đặt cọc",
        "status": status,
        "sync_status": "PENDING",
        "evidence_phash": "00ff00ff00ff00ff",
        "created_at": "2026-12-01T00:00:00+00:00",
    }


def _dispute_row(dispute_id, report_id):
    return {"dispute_id": dispute_id, "report_id": report_id, "status": "PROCESSING", "sync_status": "PENDING"}


STORES = [
    USER_STORE,
    REPORT_STORE,
    DISPUTE_STORE,
    GUARDIAN_LINKS,
    REGIONAL_ALERTS,
    AuditRepository.LOGS,
    BankRepository.BANKS,
    LookupRepository.HISTORY,
    GraphService.OFFLINE_REGISTRY,
    OutboxSyncService.OUTBOX_QUEUE,
    OutboxSyncService.APPROVED_PHASHES,
    ReputationService.REPORTER_LEDGER,
    ReputationService.SUBMISSION_TIMESTAMPS,
    FcmAdapter.DEVICE_REGISTRY,
    account_status._known,
]


@pytest.fixture(autouse=True)
def memory(monkeypatch):
    before = [copy.copy(store) for store in STORES]
    monkeypatch.setattr(ConfigRepository, "CONFIGS", dict(ConfigRepository.CONFIGS))
    monkeypatch.setattr(FcmAdapter, "UNSAVED_PHONES", set(), raising=False)
    HotLookupCache.clear()
    for store in (REPORT_STORE, DISPUTE_STORE, OutboxSyncService.OUTBOX_QUEUE):
        store.clear()
    USER_STORE[USER] = _account(USER)
    REPORT_STORE.insert(0, _report_row(REPORT))
    REPORT_STORE.insert(0, _report_row(OFFICIAL_REPORT, "domain", "vietcombank.com.vn"))
    DISPUTE_STORE.insert(0, _dispute_row(DISPUTE, REPORT))
    GUARDIAN_LINKS[USER] = [{"guardian_phone": GUARDIAN, "is_confirmed": False, "can_receive_sos": True}]
    REGIONAL_ALERTS.insert(0, {"id": OFFICIAL_REPORT, "lat": 10.7, "lng": 106.6})
    yield
    HotLookupCache.clear()
    for store, content in zip(STORES, before):
        store.clear()
        (store.extend if isinstance(store, list) else store.update)(content)


@pytest.fixture
def database(monkeypatch):
    db = _Database()
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", db.connect)
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", db.connect)
    return db


@pytest.fixture(autouse=True)
def graph(monkeypatch):
    fake = _Graph()
    for module in (admin, disputes):
        monkeypatch.setattr(module, "get_neo4j_driver", lambda: fake)
    monkeypatch.setattr(repositories, "is_neo4j_configured", lambda: True)
    return fake


def _remembered():
    used = {k: v for k, v in ReputationService.REPORTER_LEDGER.items() if any(v.values())}
    recent = {k: v for k, v in ReputationService.SUBMISSION_TIMESTAMPS.items() if v}
    ignored = (ReputationService.REPORTER_LEDGER, ReputationService.SUBMISSION_TIMESTAMPS, account_status._known)
    stores = [store for store in STORES if not any(store is other for other in ignored)]
    return repr((stores, used, recent, ConfigRepository.CONFIGS))


def _error(res):
    detail = res.json().get("detail")
    return res.status_code, detail["code"] if isinstance(detail, dict) else None


def _png():
    image = BytesIO()
    Image.new("RGB", (40, 40), color=(90, 30, 160)).save(image, format="PNG")
    return image.getvalue()


def _post(path, body):
    return client.post(f"/api/v1{path}", json=body)


def _submit_report(**changes):
    form = {
        "entity_type": "phone_number",
        "entity_value": NUMBER,
        "incident_type": "DEPOSIT_SCAM",
        "description": "Lừa chuyển khoản đặt cọc",
        "reporter_id": NEW_GUARDIAN,
        **changes,
    }
    return client.post("/api/v1/reports/submit", data=form, files={"evidence_image": ("a.png", _png(), "image/png")})


def _submit_dispute(report_id=REPORT):
    return client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": report_id,
            "applicant_name": "Người Khiếu Nại",
            "applicant_phone": NUMBER,
            "citizen_id": "079200012345",
            "reason": "Đây là số của tôi, đề nghị gỡ cảnh báo",
        },
        files=id_photos(),
    )


def _moderate(decision="APPROVED", report_id=REPORT, **extra):
    return _post(f"/admin/reports/{report_id}/moderate", {"decision": decision, "lat": 21.03, "lng": 105.85, **extra})


def _resolve(decision="ACCEPTED", dispute_id=DISPUTE):
    return _post(f"/admin/disputes/{dispute_id}/resolve", {"decision": decision})


def _guardian(action, phone=GUARDIAN, **extra):
    return _post(f"/sos/{action}-guardian", {"user_phone": USER, "guardian_phone": phone, **extra})


def _lock(phone=USER):
    return _post(f"/admin/users/{phone}/status", {"status": "banned"})


def _bank(**changes):
    return {"bin": "970499", "code": "TST", "short_name": "TestBank", "name": "Ngân hàng thử", **changes}


def _weights():
    return client.put("/api/v1/admin/configs", json={"w_graph": 0.35, "w_payment": 0.30})


def _register(**changes):
    body = {"full_name": "Người Mới", "phone": NEW_GUARDIAN, "password": PASSWORD, **changes}
    return _post("/auth/register", body)


def _login(phone, password=PASSWORD):
    return _post("/auth/login", {"phone": phone, "password": password})


def _me(phone):
    token = create_access_token({"sub": f"id-{phone}", "phone": phone, "role": "user"})
    return client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})


def _device(token="may-moi"):
    return _post("/sos/register-device", {"user_phone": GUARDIAN, "fcm_token": token, "device_state": "OFFLINE"})


def _sos():
    return _post("/sos/trigger", {"user_id": USER, "suspicious_entity": NUMBER, "credit_score": 5})


WRITES = {
    "register": (_register, "INSERT INTO users", 201),
    "report": (_submit_report, "INSERT INTO image_hashes", 201),
    "dispute": (_submit_dispute, "INSERT INTO disputes", 201),
    "automatic dispute": (lambda: _submit_dispute(OFFICIAL_REPORT), "UPDATE disputes SET status", 201),
    "link": (lambda: _guardian("link", NEW_GUARDIAN, relationship="Con"), "INSERT INTO family_guardians", 200),
    "confirm": (lambda: _guardian("confirm"), "UPDATE family_guardians", 200),
    "unlink": (lambda: _guardian("unlink"), "DELETE FROM family_guardians", 200),
    "approve": (_moderate, "INSERT INTO area_alerts", 200),
    "reject": (lambda: _moderate("REJECTED"), "UPDATE scam_reports SET status", 200),
    "accept": (_resolve, "UPDATE scam_reports SET status = 'DISPUTED'", 200),
    "refuse": (lambda: _resolve("REJECTED"), "UPDATE disputes SET status", 200),
    "lock": (_lock, "UPDATE users", 200),
    "add bank": (lambda: _post("/admin/banks", _bank()), "INSERT INTO banks", 200),
    "edit bank": (lambda: client.put("/api/v1/admin/banks/970436", json=_bank(code="VCB")), "INSERT INTO banks", 200),
    "weights": (_weights, "w_payment", 200),
}


@pytest.mark.parametrize("fault", ["down", "halfway"])
@pytest.mark.parametrize("name", WRITES)
def test_a_failed_write_is_reported_and_can_be_sent_again(database, graph, name, fault):
    send, statement, done = WRITES[name]
    before = _remembered()
    if fault == "down":
        database.down = True
    else:
        database.broken = statement
    for _ in range(2):
        assert _error(send()) == BUSY
    assert _remembered() == before
    assert database.writes == [] and graph.writes == []

    database.down, database.broken = False, None
    assert send().status_code == done
    assert _remembered() != before
    database.writes = [w for w in database.writes if "INSERT INTO audit_logs" not in w[0]]
    assert len([1 for sql, params in database.writes if statement in f"{sql} {params}"]) == 1


@pytest.mark.parametrize("name", WRITES)
def test_everything_still_works_without_a_database(name):
    send, _, done = WRITES[name]
    before = _remembered()
    assert send().status_code == done
    assert _remembered() != before


def test_a_report_that_failed_does_not_count_against_the_sender(database):
    database.down = True
    for _ in range(ReputationService.BURST_MAX_REPORTS + 1):
        assert _error(_submit_report()) == BUSY
    database.down = False
    data = _submit_report().json()["data"]
    assert (data["spam_flagged"], data["reporter_reputation"]) == (False, 42.0)


STORED = {
    "dispute": (lambda: _submit_dispute(STORED_REPORT), "REPORT_NOT_FOUND"),
    "moderate": (lambda: _moderate(report_id=STORED_REPORT), "REPORT_NOT_FOUND"),
    "resolve": (lambda: _resolve(dispute_id=STORED_DISPUTE), "DISPUTE_NOT_FOUND"),
    "lock": (lambda: _lock(STORED_USER), "USER_NOT_FOUND"),
    "me": (lambda: _me(STORED_USER), "USER_NOT_FOUND"),
}


@pytest.mark.parametrize("name", STORED)
def test_an_unreadable_database_is_not_a_missing_record(database, name):
    send, missing = STORED[name]
    before = _remembered()
    database.down = True
    assert _error(send()) == BUSY
    database.down = False
    assert _error(send()) == (404, missing)
    assert _remembered() == before

    database.rows = {
        "FROM scam_reports sr": [_report_row(STORED_REPORT)],
        "FROM disputes WHERE id": [_dispute_row(STORED_DISPUTE, STORED_REPORT)],
        "FROM users WHERE phone": [_account(STORED_USER)],
    }
    assert send().status_code in (200, 201)


def test_a_dispute_is_not_settled_while_its_report_cannot_be_read(database, graph):
    DISPUTE_STORE.insert(0, _dispute_row(STORED_DISPUTE, STORED_REPORT))
    before = _remembered()
    database.broken = "FROM scam_reports sr"
    assert _error(_resolve(dispute_id=STORED_DISPUTE)) == BUSY
    assert _remembered() == before
    assert database.writes == [] and graph.writes == []


@pytest.mark.parametrize(
    "send, code",
    [
        (_moderate, "REPORT_NOT_FOUND"),
        (_resolve, "DISPUTE_NOT_FOUND"),
        (_lock, "USER_NOT_FOUND"),
        (lambda: _guardian("confirm"), "GUARDIAN_LINK_NOT_FOUND"),
    ],
)
def test_a_record_deleted_from_the_database_is_not_changed_in_memory(database, graph, send, code):
    before = _remembered()
    database.row_exists = False
    assert _error(send()) == (404, code)
    assert _remembered() == before and graph.writes == []


def test_signing_in_tells_a_wrong_password_from_an_unreadable_database(database):
    database.down = True
    assert _error(_login(STORED_USER)) == BUSY
    assert _login(USER).status_code == 200
    assert _error(_login(USER, "sai-mat-khau")) == (401, "INVALID_CREDENTIALS")

    database.down = False
    assert _error(_login(STORED_USER)) == (401, "INVALID_CREDENTIALS")
    database.rows = {"FROM users WHERE phone": [_account(STORED_USER)]}
    assert _login(STORED_USER).status_code == 200


def test_a_device_that_was_not_saved_still_receives_sos(database):
    GUARDIAN_LINKS[USER][0]["is_confirmed"] = True
    old = {"fcm_token": "expired_may-cu", "device_state": "ONLINE", "is_active": True, "updated_at": "2026-12-01"}
    database.rows = {"FROM user_devices": [old]}
    database.broken = "INSERT INTO user_devices"
    assert _error(_device()) == BUSY
    assert database.writes == []

    assert [d["delivery_status"] for d in _sos().json()["deliveries"]] == ["PENDING"]
    database.down = True
    assert [d["delivery_status"] for d in _sos().json()["deliveries"]] == ["PENDING"]

    database.down, database.broken = False, None
    assert _device().status_code == 200
    assert FcmAdapter.get_registered_devices(GUARDIAN)[0]["fcm_token"] == "expired_may-cu"


LOOKUPS = {
    "entity": {"json": {"entity_type": "phone_number", "value": "0987654321"}},
    "post": {"json": {"content": "Công an yêu cầu chuyển tiền ngay vào tài khoản 1029384756"}},
    "url": {"json": {"url": "https://vietcombank-verify-login.com/auth", "user_id": USER}},
    "vietqr": {"json": {"qr_payload": "https://img.vietqr.io/image/970422-1029384756-compact2.png", "user_id": USER}},
    "receipt": {"files": {"image": ("a.png", _png(), "image/png")}},
    "audio": {"data": {"transcript_text": "Công an yêu cầu chuyển tiền ngay vào tài khoản 1029384756"}},
}


@pytest.mark.parametrize("name", LOOKUPS)
def test_a_lookup_answers_in_full_when_its_history_cannot_be_saved(database, name):
    expected = client.post(f"/api/v1/verify/{name}", **LOOKUPS[name])
    assert expected.status_code == 200 and len(database.saved("INSERT INTO lookup_history")) == 1
    database.broken = "INSERT INTO lookup_history"
    res = client.post(f"/api/v1/verify/{name}", **LOOKUPS[name])
    assert (res.status_code, res.json()) == (200, expected.json())
    assert database.refused == 1


def test_sos_is_sent_when_its_log_cannot_be_saved(database):
    GUARDIAN_LINKS[USER][0]["is_confirmed"] = True
    database.broken = "INSERT INTO sos_alerts"
    res = _sos()
    assert res.status_code == 200 and len(res.json()["deliveries"]) == 1
    assert database.refused == 1


@pytest.mark.parametrize("name", ["approve", "reject", "accept", "automatic dispute", "lock", "add bank", "weights"])
def test_a_decision_stands_when_its_audit_entry_cannot_be_saved(database, name):
    send, statement, done = WRITES[name]
    database.broken = "INSERT INTO audit_logs"
    assert send().status_code == done
    assert database.refused == 1
    assert any(statement in f"{sql} {params}" for sql, params in database.writes)


@pytest.mark.parametrize("name", ["approve", "accept", "automatic dispute"])
@pytest.mark.parametrize("status_saved", [True, False])
def test_a_decision_is_kept_while_the_graph_is_down_and_synced_later(database, graph, name, status_saved):
    send, _, done = WRITES[name]
    graph.up = False
    database.broken = None if status_saved else "SET sync_status = %s"
    res = send()
    assert (res.status_code, res.json()["data"]["sync_status"]) == (done, "FAILED")
    decided = [p for sql in ("UPDATE scam_reports SET status = %s", "UPDATE disputes SET status = %s") for p in database.saved(sql)]
    assert [params[1] for params in decided] == ["PENDING"]
    assert {p[0] for p in database.saved("SET sync_status = %s WHERE")} == ({"FAILED"} if status_saved else set())

    graph.up, database.broken = True, None
    data = _post("/admin/outbox/retry", {}).json()["data"]
    assert (data["synced_count"], data["failed_count"]) == (1, 0)
    assert len(graph.writes) == 1
    assert database.saved("UPDATE scam_reports SET sync_status")[-1][0] == "SYNCED"


def test_a_decision_whose_sync_status_was_not_saved_is_synced_after_a_restart(database, graph):
    database.broken = "SET sync_status = %s"
    assert _moderate().json()["data"]["sync_status"] == "SYNCED"
    OutboxSyncService.OUTBOX_QUEUE.clear()
    database.broken = None
    database.rows = {"sr.status = 'APPROVED' AND sr.sync_status IN": [_report_row(REPORT, status="APPROVED")]}
    assert _post("/admin/outbox/retry", {}).json()["data"]["synced_count"] == 1
    assert len(graph.writes) == 2


@pytest.mark.parametrize(
    "name, code",
    [
        ("register", "INVALID_DATA"),
        ("report", "INVALID_DATA"),
        ("dispute", "INVALID_DATA"),
        ("approve", "INVALID_DATA"),
        ("add bank", "INVALID_BANK_CONFIG"),
        ("weights", "INVALID_SYSTEM_CONFIGS"),
    ],
)
@pytest.mark.parametrize("error", [psycopg.errors.StringDataRightTruncation, psycopg.errors.CheckViolation])
def test_content_the_database_refuses_is_not_a_busy_database(database, graph, name, code, error):
    send, database.broken, _ = WRITES[name]
    database.error = error
    before = _remembered()
    assert _error(send()) == (400, code)
    assert _remembered() == before
    assert database.writes == [] and graph.writes == []


def test_long_content_is_cut_to_fit_its_column(database):
    profile = "https://facebook.com/" + "a" * 300
    assert _submit_report(entity_type="social_profile", entity_value=profile).status_code == 201
    assert _moderate(community_group="Tổ dân phố " * 20).status_code == 200
    title = database.saved("INSERT INTO scam_reports")[0][4]
    group = database.saved("INSERT INTO area_alerts")[0][3]
    assert title.startswith("[DEPOSIT_SCAM] https://facebook.com/") and len(title) == 250
    assert group.startswith("Tổ dân phố") and len(group) == 100
