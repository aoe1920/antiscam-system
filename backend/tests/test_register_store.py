import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import auth
from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import hash_password
from backend.app.main import app

client = TestClient(app)
PHONE = "0900000555"
UNCLAIMED = "unclaimed_mobile_account"


class _Database:
    def __init__(self):
        self.users = {}
        self.failing_reads = 0
        self.missed_reads = 0
        self.failing_writes = 0

    def connect(self, dsn, **kwargs):
        return _Connection(self, as_dict="row_factory" in kwargs)


class _Connection:
    def __init__(self, db, as_dict):
        self.db = db
        self.as_dict = as_dict
        self.row = None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def cursor(self):
        return self

    def fetchone(self):
        return self.row

    def execute(self, sql, params=()):
        assert sql.count("%s") == len(params)
        self.row = None
        if sql.lstrip().startswith("SELECT"):
            if self.db.failing_reads:
                self.db.failing_reads -= 1
                raise pg_store.psycopg.OperationalError("connection lost")
            if self.db.missed_reads:
                self.db.missed_reads -= 1
                return
            column = "email" if "lower(email)" in sql else "phone"
            found = next((u for u in self.db.users.values() if u[column] == params[0]), None)
            self.row = dict(found) if found else None
            return
        if self.db.failing_writes:
            self.db.failing_writes -= 1
            raise pg_store.psycopg.OperationalError("connection lost")
        full_name, phone, email, hashed_password, role, status = params
        current = self.db.users.get(phone)
        if email and any(u["email"] == email and p != phone for p, u in self.db.users.items()):
            raise pg_store.psycopg.errors.UniqueViolation("users_email_key")
        if current and f"WHERE users.hashed_password = '{UNCLAIMED}'" in sql and current["hashed_password"] != UNCLAIMED:
            return
        user_id = current["user_id"] if current else f"id-{phone}"
        self.db.users[phone] = {
            "user_id": user_id,
            "full_name": full_name,
            "phone": phone,
            "email": email,
            "hashed_password": hashed_password,
            "role": role,
            "status": status,
            "suspended_until": None,
            "created_at": "2026-11-01T00:00:00Z",
        }
        self.row = (user_id,)


@pytest.fixture
def database(monkeypatch):
    db = _Database()
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", db.connect)
    users = dict(auth.USER_STORE)
    yield db
    auth.USER_STORE.clear()
    auth.USER_STORE.update(users)


def _account(phone, password, **changes):
    return {
        "user_id": f"id-{phone}",
        "full_name": "Chủ Tài Khoản",
        "phone": phone,
        "email": None,
        "hashed_password": password if password in (UNCLAIMED, "google_oauth_account") else hash_password(password),
        "role": "user",
        "status": "active",
        "suspended_until": None,
        "created_at": "2026-11-01T00:00:00Z",
        **changes,
    }


def _register(password="MatKhauMoi2!", **extra):
    body = {"full_name": "Người Khác", "phone": PHONE, "password": password, **extra}
    return client.post("/api/v1/auth/register", json=body)


def _login(password):
    return client.post("/api/v1/auth/login", json={"phone": PHONE, "password": password}).status_code


def test_register_stops_when_the_account_lookup_fails(database):
    database.users[PHONE] = _account(PHONE, "MatKhauCu1!")
    database.failing_reads = 1

    response = _register()

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "DATABASE_UNAVAILABLE"
    assert _login("MatKhauCu1!") == 200
    assert _login("MatKhauMoi2!") == 401


def test_register_never_replaces_a_registered_account(database):
    database.users[PHONE] = _account(PHONE, "MatKhauCu1!", role="admin", status="suspended")
    before = dict(database.users[PHONE])
    database.missed_reads = 1

    response = _register()

    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "PHONE_ALREADY_EXISTS"
    assert database.users[PHONE] == before
    assert PHONE not in auth.USER_STORE


def test_register_claims_a_phone_that_was_only_invited(database):
    database.users[PHONE] = _account(PHONE, UNCLAIMED, full_name="SmartGuard 0555")

    response = _register()

    assert response.status_code == 201
    assert response.json()["data"]["user_id"] == f"id-{PHONE}"
    auth.USER_STORE.clear()
    assert _login("MatKhauMoi2!") == 200


def test_register_reports_a_failed_write_and_can_be_retried(database):
    database.failing_writes = 1

    assert _register().status_code == 503
    assert PHONE not in auth.USER_STORE
    assert _register().status_code == 201
    assert _login("MatKhauMoi2!") == 200


def test_register_names_an_email_that_is_already_used(database):
    database.users["0900000556"] = _account("0900000556", "MatKhauCu1!", email="da.dung@example.com")

    response = _register(email="da.dung@example.com")

    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "EMAIL_ALREADY_EXISTS"
    assert PHONE not in auth.USER_STORE


def test_new_account_keeps_the_id_assigned_by_the_database(database):
    assert _register().json()["data"]["user_id"] == f"id-{PHONE}"
    assert auth.USER_STORE[PHONE]["user_id"] == f"id-{PHONE}"


@pytest.mark.parametrize("fault, expected", [("failing_reads", 503), ("missed_reads", 403)])
def test_google_sign_in_does_not_unlock_a_banned_account(database, monkeypatch, fault, expected):
    monkeypatch.setattr(
        auth,
        "verify_google_id_token",
        lambda credential: {"email": "nguoi.dung@example.com", "sub": "google-sub", "name": "Người Dùng"},
    )
    body = {"credential": "x" * 40}
    assert client.post("/api/v1/auth/google", json=body).status_code == 200
    phone = next(p for p in database.users if p.startswith("gg_"))
    database.users[phone]["status"] = "banned"
    auth.USER_STORE.clear()
    setattr(database, fault, 2 if fault == "missed_reads" else 1)

    assert client.post("/api/v1/auth/google", json=body).status_code == expected
    assert database.users[phone]["status"] == "banned"
