import time
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import auth
from backend.app.core import account_status, security
from backend.app.core.account_status import USER_STORE
from backend.app.core.config import Settings, settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token, decode_access_token, hash_password
from backend.app.main import app

client = TestClient(app)

USER, ADMIN, GOOGLE_USER, STRANGER = "0900000721", "0900000722", "gg_0a1b2c3d4e5f", "0900000724"
PASSWORD = "MatKhau123@"
DAY = 24 * 3600


def _account(phone, role="user", **changes):
    return {
        "user_id": f"id-{phone}",
        "full_name": "Người Dùng",
        "phone": phone,
        "email": f"{phone}@example.com",
        "hashed_password": hash_password(PASSWORD),
        "role": role,
        "status": "active",
        "suspended_until": None,
        "created_at": "2026-11-01T00:00:00Z",
        **changes,
    }


@pytest.fixture(autouse=True)
def accounts():
    users = dict(USER_STORE)
    account_status._known.clear()
    USER_STORE.update({USER: _account(USER), ADMIN: _account(ADMIN, "admin"), GOOGLE_USER: _account(GOOGLE_USER)})
    yield USER_STORE
    USER_STORE.clear()
    USER_STORE.update(users)
    account_status._known.clear()


def _token(phone=USER, role="user", expires=DAY):
    return create_access_token({"sub": f"id-{phone}", "phone": phone, "role": role}, expires_delta=expires)


def _login(phone=USER):
    return client.post("/api/v1/auth/login", json={"phone": phone, "password": PASSWORD}).json()


def _google(monkeypatch, phone):
    info = {"email": f"{phone}@example.com", "sub": phone, "name": "Người Dùng"}
    monkeypatch.setattr(auth, "verify_google_id_token", lambda credential: info)
    return client.post("/api/v1/auth/google", json={"credential": "x" * 40}).json()


def _refresh(token):
    return client.post("/api/v1/auth/refresh", headers={"Authorization": f"Bearer {token}"})


def _error(res):
    return res.status_code, res.json()["detail"]["code"]


def _lifetime(data):
    claims = decode_access_token(data["access_token"])
    assert claims["exp"] - claims["iat"] == data["expires_in"]
    return data["expires_in"]


@pytest.mark.parametrize("phone, days", [(USER, 30), (ADMIN, 1)])
def test_session_length_depends_on_the_role(monkeypatch, phone, days):
    assert _lifetime(_login(phone)["data"]) == days * DAY
    assert _lifetime(_google(monkeypatch, phone)["data"]) == days * DAY


def test_refresh_returns_a_longer_session_in_the_login_format(monkeypatch):
    old = _token(expires=DAY)
    res = _refresh(old)
    assert res.status_code == 200
    data, login = res.json()["data"], _login()["data"]
    assert {**data, "access_token": None} == {**login, "access_token": None}
    assert _lifetime(data) == 2_592_000
    assert decode_access_token(data["access_token"])["exp"] > decode_access_token(old)["exp"]
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    assert client.get("/api/v1/auth/me", headers=headers).json()["data"]["phone"] == USER

    google = _google(monkeypatch, GOOGLE_USER)["data"]
    assert _refresh(google["access_token"]).json()["data"]["user"] == google["user"]


def test_a_token_issued_before_the_change_lives_until_its_own_expiry(monkeypatch):
    old = _token(expires=DAY)
    issued = time.time()
    headers = {"Authorization": f"Bearer {old}"}
    monkeypatch.setattr(security, "time", SimpleNamespace(time=lambda: issued + DAY - 60))
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200
    monkeypatch.setattr(security, "time", SimpleNamespace(time=lambda: issued + DAY + 60))
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    assert _error(_refresh(old)) == (401, "TOKEN_EXPIRED_OR_INVALID")


@pytest.mark.parametrize("change, code", [("suspended", "ACCOUNT_SUSPENDED"), ("banned", "ACCOUNT_BANNED")])
def test_a_locked_account_cannot_refresh(accounts, change, code):
    accounts[USER]["status"] = change
    assert _error(_refresh(_token())) == (403, code)


def test_a_finished_suspension_can_refresh(accounts):
    accounts[USER].update(status="suspended", suspended_until="2026-01-01 00:00:00+00")
    assert _refresh(_token()).status_code == 200


def test_admin_sessions_are_never_refreshed(accounts):
    assert _error(_refresh(_token(ADMIN, "admin"))) == (403, "ADMIN_REFRESH_FORBIDDEN")
    assert _error(_refresh(_token(ADMIN, "user"))) == (403, "ADMIN_REFRESH_FORBIDDEN")
    accounts[ADMIN]["role"] = "user"
    assert _error(_refresh(_token(ADMIN, "admin"))) == (403, "ADMIN_REFRESH_FORBIDDEN")


@pytest.mark.parametrize("value", [None, "", "Bearer", "Bearer ", "Basic abc", "Bearer a.b.c"])
def test_a_broken_session_cannot_refresh(value):
    headers = {} if value is None else {"Authorization": value}
    assert _error(client.post("/api/v1/auth/refresh", headers=headers)) == (401, "TOKEN_EXPIRED_OR_INVALID")


def test_a_session_without_an_account_cannot_refresh():
    assert _error(_refresh(_token(STRANGER))) == (401, "TOKEN_EXPIRED_OR_INVALID")
    assert _error(_refresh(create_access_token({"sub": f"id-{USER}", "role": "user"}))) == (401, "TOKEN_EXPIRED_OR_INVALID")


def test_refresh_asks_the_database_every_time(monkeypatch):
    rows = {USER: _account(USER)}
    monkeypatch.setattr(SupabasePgStore, "is_enabled", classmethod(lambda cls: True))
    monkeypatch.setattr(SupabasePgStore, "fetch_account", rows.get)
    token = _token()
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    rows[USER]["status"] = "banned"
    assert _error(_refresh(token)) == (403, "ACCOUNT_BANNED")

    def down(phone):
        raise ConnectionError("database is down")

    monkeypatch.setattr(SupabasePgStore, "fetch_account", down)
    assert _error(_refresh(token)) == (503, "DATABASE_UNAVAILABLE")


def test_one_environment_variable_restores_the_24_hour_session(monkeypatch):
    assert Settings(_env_file=None).USER_TOKEN_EXPIRE_MINUTES == 30 * 24 * 60
    monkeypatch.setenv("USER_TOKEN_EXPIRE_MINUTES", "1440")
    restored = Settings(_env_file=None).USER_TOKEN_EXPIRE_MINUTES
    monkeypatch.setattr(settings, "USER_TOKEN_EXPIRE_MINUTES", restored)
    assert _lifetime(_login()["data"]) == DAY
    assert _lifetime(_refresh(_token()).json()["data"]) == DAY
