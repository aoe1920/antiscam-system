import re

import pytest
from fastapi.testclient import TestClient

from backend.app.core import pg_store
from backend.app.core.account_status import USER_STORE, _known
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.repositories import AuditRepository
from backend.tests.test_write_errors import _Database, _account

client = TestClient(app)
ADMIN, USER = "0900000631", "0900000632"
PEOPLE = {
    ADMIN: {"full_name": "Quản Trị", "role": "admin"},
    USER: {"full_name": "Đặng Thị Ánh"},
    "0900000633": {"full_name": "Dang Van Binh", "status": "banned"},
    "0900000634": {"full_name": "Lê Hết Hạn", "status": "suspended", "suspended_until": "2026-01-01T00:00:00+00:00"},
    "0900000635": {"full_name": "Lê Chưa Mở", "status": "suspended", "suspended_until": "2099-01-01T00:00:00+00:00"},
    "gg_1234567890": {"full_name": "Người Dùng Google"},
}


@pytest.fixture(autouse=True)
def stores():
    users, logs = dict(USER_STORE), list(AuditRepository.LOGS)
    USER_STORE.clear()
    _known.clear()
    for n, (phone, changes) in enumerate(PEOPLE.items()):
        USER_STORE[phone] = _account(phone, created_at=f"2026-12-0{n + 1}T00:00:00+00:00", user_id=f"usr-{n}", **changes)
    yield
    USER_STORE.clear()
    USER_STORE.update(users)
    AuditRepository.LOGS[:] = logs
    _known.clear()


def _bearer(phone=ADMIN, role="admin"):
    return {"Authorization": f"Bearer {create_access_token({'sub': 'usr-0', 'phone': phone, 'role': role})}"}


def _list(**params):
    res = client.get("/api/v1/admin/users", params=params, headers=_bearer())
    assert res.status_code == 200
    return res.json()["data"]


def _names(**params):
    return [row["full_name"] for row in _list(**params)["items"]]


@pytest.mark.parametrize("path", ["/users", "/users/usr-1/phone"])
def test_only_admins_read_the_list(path):
    path = f"/api/v1/admin{path}"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=_bearer(USER, "user")).status_code == 403
    assert client.get(path, headers=_bearer(USER, "admin")).status_code == 403


@pytest.mark.parametrize("query", ["đặng", "Dang", "ĐẶNG", " dang "])
def test_names_are_found_with_or_without_accents(query):
    assert sorted(_names(q=query)) == ["Dang Van Binh", "Đặng Thị Ánh"]


@pytest.mark.parametrize("query", ["0900000632", "0900 000 632", "+84900000632", "84900000632", "632"])
def test_a_phone_is_found_however_it_is_typed(query):
    assert _names(q=query) == ["Đặng Thị Ánh"]


def test_status_filter_treats_an_expired_lock_as_active():
    assert _names(status="suspended") == ["Lê Chưa Mở"]
    assert _names(status="banned") == ["Dang Van Binh"]
    assert "Lê Hết Hạn" in _names(status="active")
    assert client.get("/api/v1/admin/users?status=khac", headers=_bearer()).status_code == 422


def test_pages_cover_everyone_once():
    pages = [_list(page=n, page_size=4) for n in (1, 2, 3)]
    assert [len(p["items"]) for p in pages] == [4, 2, 0]
    assert {p["total"] for p in pages} == {6}
    assert len({row["user_id"] for p in pages for row in p["items"]}) == 6


def test_the_list_hides_phones_and_never_has_passwords():
    res = client.get("/api/v1/admin/users", headers=_bearer())
    assert "hashed_password" not in res.text and ":" not in str([r["full_name"] for r in res.json()["data"]["items"]])
    assert not re.search(r"0900000\d{3}|gg_\d", res.text)
    rows = {row["user_id"]: row for row in res.json()["data"]["items"]}
    assert rows["usr-1"]["phone_masked"] == "090****632"
    assert rows["usr-5"]["phone_masked"] == "Tài khoản Google"
    assert (rows["usr-0"]["is_me"], rows["usr-1"]["is_me"]) == (True, False)


def test_a_phone_is_shown_on_request_and_that_is_logged():
    res = client.get("/api/v1/admin/users/usr-1/phone", headers=_bearer())
    assert res.json()["data"]["phone"] == USER
    entry = AuditRepository.LOGS[0]
    assert (entry["action"], entry["actor_id"], entry["target_id"]) == ("VIEW_USER_PHONE", "usr-0", "usr-1")
    assert USER not in str(entry)
    assert client.get("/api/v1/admin/users/khong-co/phone", headers=_bearer()).status_code == 404


def _lock(key, status="banned"):
    return client.post(f"/api/v1/admin/users/{key}/status", json={"status": status, "reason": "spam"}, headers=_bearer())


def test_an_account_is_locked_by_its_id_and_the_list_follows():
    res = _lock("usr-1")
    assert res.status_code == 200
    assert USER not in res.text
    assert sorted(_names(status="banned")) == ["Dang Van Binh", "Đặng Thị Ánh"]
    assert AuditRepository.LOGS[0]["action"] == "UPDATE_USER_STATUS"


@pytest.mark.parametrize("key", [ADMIN, "usr-0"])
@pytest.mark.parametrize("status", ["banned", "suspended"])
def test_admins_cannot_lock_themselves(key, status):
    res = _lock(key, status)
    assert (res.status_code, res.json()["detail"]["code"]) == (400, "CANNOT_LOCK_SELF")
    assert USER_STORE[ADMIN]["status"] == "active"
    assert _lock(key, "active").status_code == 200


@pytest.fixture
def database(monkeypatch):
    db = _Database()
    db.asked = []
    answer = db.answer
    db.answer = lambda sql, params: (db.asked.append((sql, params)), answer(sql, params))[1]
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", db.connect)
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", db.connect)
    db.rows = {
        "SELECT COUNT(*) AS total FROM users": [{"total": 41}],
        "ORDER BY created_at DESC, id": [_account(USER, user_id="usr-1")],
        "status, suspended_until::text AS suspended_until FROM users WHERE phone": [_account(ADMIN, role="admin")],
    }
    return db


def test_the_database_search_escapes_wildcards_and_pages(database):
    data = _list(q="50%_ánh", status="banned", page=3, page_size=20)
    assert data["total"] == 41
    sql, params = next(asked for asked in database.asked if "OFFSET" in asked[0])
    assert params[2:] == ("%50\\%\\_anh%", "banned", 20, 40)
    assert len(params[0]) == len(params[1])
    assert "password" not in sql


def test_the_accent_table_matches_letter_by_letter():
    from backend.app.core.pg_admin import _ACCENTED, _PLAIN
    from backend.app.services.user_directory import _plain

    assert _plain(_ACCENTED) == _PLAIN


def test_a_database_that_is_down_is_not_an_empty_list(database):
    database.broken = "SELECT COUNT(*)"
    res = client.get("/api/v1/admin/users", headers=_bearer())
    assert (res.status_code, res.json()["detail"]["code"]) == (503, "DATABASE_UNAVAILABLE")
