import pytest
from fastapi.testclient import TestClient

from backend.app.core.account_status import USER_STORE, _known
from backend.app.core.audit import HIDDEN, scrub
from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.repositories import AuditRepository, BankRepository, ConfigRepository
from backend.tests.test_write_errors import _Database, _account

client = TestClient(app)

ADMINS = {"0900000601": "Quản Trị Một", "0900000602": "Quản Trị Hai"}
USER = "0900000603"
BANK = {"bin": "970499", "code": "THU", "short_name": "NganHangThu", "name": "Ngân hàng chạy thử"}


def _id(phone):
    return f"admin-{phone[-1]}"


@pytest.fixture(autouse=True)
def stores():
    users, banks, logs = dict(USER_STORE), dict(BankRepository.BANKS), list(AuditRepository.LOGS)
    configs = dict(ConfigRepository.CONFIGS)
    _known.clear()
    AuditRepository.LOGS.clear()
    for phone, name in ADMINS.items():
        USER_STORE[phone] = _account(phone, role="admin", full_name=name, user_id=_id(phone))
    USER_STORE[USER] = _account(USER)
    yield
    for store, before in ((USER_STORE, users), (BankRepository.BANKS, banks)):
        store.clear()
        store.update(before)
    AuditRepository.LOGS[:] = logs
    ConfigRepository.CONFIGS = configs
    _known.clear()


def _as(phone):
    token = create_access_token({"sub": _id(phone), "phone": phone, "role": "admin"})
    return {"Authorization": f"Bearer {token}"}


def _logs(admin="0900000601"):
    res = client.get("/api/v1/admin/audit-logs", headers=_as(admin))
    assert res.status_code == 200
    return res.json()["data"]


def test_each_admin_signs_their_own_actions():
    for phone in ADMINS:
        assert client.put("/api/v1/admin/configs", json={"phash_max_distance": 9}, headers=_as(phone)).status_code == 200
    second, first = _logs()
    assert [first["actor_id"], second["actor_id"]] == ["admin-1", "admin-2"]
    assert [first["actor_name"], second["actor_name"]] == list(ADMINS.values())
    assert first["actor_phone_masked"] == "090****601"
    assert "0900000601" not in str(first)


def test_a_name_sent_by_the_browser_does_not_become_the_actor():
    client.put(
        "/api/v1/admin/configs",
        json={"phash_max_distance": 9},
        headers={**_as("0900000602"), "X-Actor": "admin-1"},
    )
    assert _logs()[0]["actor_id"] == "admin-2"


def test_work_done_by_the_server_is_signed_system():
    AuditRepository.record("AUTO_RESOLVE_DISPUTE", "disputes", "dsp_1")
    assert _logs()[0]["actor_id"] == "system"


@pytest.mark.parametrize("change", ["config", "bank", "user"])
def test_every_change_keeps_the_values_before_and_after(change):
    admin = _as("0900000601")
    if change == "config":
        client.put("/api/v1/admin/configs", json={"broadcast_radius_m": 2500}, headers=admin)
        field, before, after = "broadcast_radius_m", 3000, 2500
    elif change == "bank":
        client.post("/api/v1/admin/banks", json=BANK, headers=admin)
        client.put("/api/v1/admin/banks/970499", json={**BANK, "is_active": False}, headers=admin)
        field, before, after = "is_active", True, False
    else:
        client.post(f"/api/v1/admin/users/{USER}/status", json={"status": "banned", "reason": "spam"}, headers=admin)
        field, before, after = "status", "active", "banned"
    entry = _logs()[0]
    assert (entry["old_values"][field], entry["new_values"][field]) == (before, after)


def test_bank_known_only_to_the_database_keeps_its_old_values(monkeypatch):
    stored = {**BANK, "account_no_regex": "^[0-9]{9}$", "is_napas_supported": True, "is_active": True}
    monkeypatch.setattr(SupabasePgStore, "list_banks", classmethod(lambda cls, include_inactive=False: [stored]))
    client.put("/api/v1/admin/banks/970499", json={**BANK, "name": "Tên mới"}, headers=_as("0900000601"))
    entry = AuditRepository.LOGS[0]
    assert (entry["old_values"]["name"], entry["new_values"]["name"]) == (BANK["name"], "Tên mới")


def test_reason_written_by_an_admin_is_kept_without_the_numbers():
    token = create_access_token({"sub": "x", "phone": USER})
    client.post(
        f"/api/v1/admin/users/{USER}/status",
        json={"status": "banned", "reason": f"Gọi từ 0900 000 604, giấy tờ 001 099 000 123, mã {token}"},
        headers=_as("0900000601"),
    )
    entry = _logs()[0]
    assert entry["new_values"]["reason"] == f"Gọi từ ***604, giấy tờ ***123, mã {HIDDEN}"
    assert entry["new_values"]["account"] == "090****603"


def test_secret_fields_never_reach_the_log():
    kept = scrub({"password": "a", "nested": [{"citizen_id_hash": "b", "fcm_token": "c", "note": "ok"}], "n": 3})
    assert kept == {"password": HIDDEN, "nested": [{"citizen_id_hash": HIDDEN, "fcm_token": HIDDEN, "note": "ok"}], "n": 3}


def test_dates_ids_and_patterns_stay_readable():
    values = {
        "suspended_until": "2027-01-31T18:00:00.123456+07:00",
        "report": "11111111-1111-4111-8111-111111111111",
        "account_no_regex": "^[0-9]{6,19}$",
        "bin": "970415",
    }
    assert scrub(values) == values


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_the_log_is_read_only(method):
    AuditRepository.record("RETRY_OUTBOX", "scam_reports", "outbox")
    for path in ("/api/v1/admin/audit-logs", f"/api/v1/admin/audit-logs/{AuditRepository.LOGS[0]['id']}"):
        assert getattr(client, method)(path, headers=_as("0900000601")).status_code in (404, 405)
    assert len(_logs()) == 1


def test_database_entry_points_to_the_account_of_the_admin(monkeypatch):
    db = _Database()
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", db.connect)
    AuditRepository.record("UPSERT_BANK", "banks", "970499", actor_id="admin-2")
    assert db.saved("INSERT INTO audit_logs")[0][:3] == ("admin-2", "admin-2", "UPSERT_BANK")
