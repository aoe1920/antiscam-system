import threading
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from io import BytesIO
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api.v1.endpoints import auth
from backend.app.api.v1.endpoints import sos as sos_module
from backend.app.core import account_status, pg_store
from backend.app.core.account_status import USER_STORE
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token, hash_password
from backend.app.main import app
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.web_push_service import WebPushService

client = TestClient(app)

USER, ADMIN, RELATIVE, STRANGER = "0900000701", "0900000702", "0900000703", "0900000704"
PASSWORD = "MatKhau123@"
PASSWORD_HASH = hash_password(PASSWORD)
AUTO_TYPES = [
    "HIGH_RISK_CALL_OR_TRANSFER",
    "MESSAGE_LINK_OR_TRANSFER",
    "HIGH_RISK_CONTENT",
    "HIGH_RISK_CALL",
    "RISKY_BANK_TRANSFER",
    "RISKY_QR_TRANSFER",
]
PUSH_SUB = {"endpoint": "https://push.example/may-toi", "keys": {"p256dh": "B" * 87, "auth": "a" * 22}}


def _account(phone, role="user", **changes):
    return {
        "user_id": f"id-{phone}",
        "full_name": "Người Dùng",
        "phone": phone,
        "email": f"{phone}@example.com",
        "hashed_password": PASSWORD_HASH,
        "role": role,
        "status": "active",
        "suspended_until": None,
        "created_at": "2026-11-01T00:00:00Z",
        **changes,
    }


class _Database:
    def __init__(self):
        self.rows = {p: _account(p, r) for p, r in ((USER, "user"), (ADMIN, "admin"), (RELATIVE, "user"))}
        self.asked = []
        self.down = False

    def fetch_account(self, phone):
        self.asked.append(phone)
        if self.down:
            raise ConnectionError("database is down")
        return self.get(phone)

    def get(self, phone, **_):
        return dict(self.rows[phone]) if phone in self.rows else None

    def update(self, phone, status, suspended_until=None):
        if self.down:
            raise pg_store.StoreUnavailable()
        self.rows[phone].update(status=status, suspended_until=suspended_until)
        return self.get(phone)


@pytest.fixture(autouse=True)
def _isolated():
    users = {phone: dict(user) for phone, user in USER_STORE.items()}
    account_status._known.clear()
    yield
    USER_STORE.clear()
    USER_STORE.update(users)
    account_status._known.clear()
    sos_module.GUARDIAN_LINKS.pop(USER, None)
    FcmAdapter.DEVICE_REGISTRY.pop(USER, None)
    WebPushService.MEMORY.clear()


@pytest.fixture
def database(monkeypatch):
    db = _Database()
    monkeypatch.setattr(SupabasePgStore, "is_enabled", classmethod(lambda cls: True))
    monkeypatch.setattr(SupabasePgStore, "fetch_account", db.fetch_account)
    monkeypatch.setattr(SupabasePgStore, "get_user_by_phone", db.get)
    monkeypatch.setattr(SupabasePgStore, "update_user_status", db.update)
    return db


@pytest.fixture
def clock(monkeypatch):
    now = SimpleNamespace(value=1000.0)
    monkeypatch.setattr(account_status, "time", SimpleNamespace(monotonic=lambda: now.value))
    return now


@pytest.fixture(params=["memory", "database"])
def any_store(request):
    if request.param == "database":
        return request.getfixturevalue("database")
    USER_STORE.update({p: _account(p, r) for p, r in ((USER, "user"), (ADMIN, "admin"), (RELATIVE, "user"))})
    return None


def _bearer(phone=USER, role="user"):
    token = create_access_token({"sub": f"id-{phone}", "phone": phone, "role": role})
    return {"Authorization": f"Bearer {token}"}


def _set_status(status, suspended_until=None, phone=USER):
    return client.post(
        f"/api/v1/admin/users/{phone}/status",
        json={"status": status, "suspended_until": suspended_until},
        headers=_bearer(ADMIN, "admin"),
    )


def _in(**delta):
    return (datetime.now(timezone.utc) + timedelta(**delta)).isoformat()


def _error(res):
    detail = res.json().get("detail")
    return res.status_code, detail.get("code") if isinstance(detail, dict) else None


def _login(phone=USER):
    return client.post("/api/v1/auth/login", json={"phone": phone, "password": PASSWORD})


def _me(phone=USER, role="user"):
    return client.get("/api/v1/auth/me", headers=_bearer(phone, role))


def _family(phone=USER):
    return client.get("/api/v1/family", params={"phone": phone}, headers=_bearer(phone))


def _sos(incident_type, headers=None, sender=USER, entity="0900000799"):
    body = {"user_id": sender, "suspicious_entity": entity, "credit_score": 5, "incident_type": incident_type}
    return client.post("/api/v1/sos/trigger", json=body, headers=headers)


def _signed_in_calls():
    image = BytesIO()
    Image.new("RGB", (24, 24), color=(10, 90, 160)).save(image, format="PNG")
    link = {"user_phone": USER, "guardian_phone": STRANGER}
    return {
        "me": ("GET", "/auth/me", {}),
        "family": ("GET", "/family", {"params": {"phone": USER}}),
        "alerts": ("GET", "/family/alerts", {"params": {"phone": USER}}),
        "invite": ("POST", "/family/invite", {"json": {"phone": USER, "member_phone": STRANGER}}),
        "leave": ("POST", "/family/leave", {"json": {"phone": USER}}),
        "guardians": ("GET", "/sos/guardians", {"params": {"phone": USER}}),
        "link": ("POST", "/sos/link-guardian", {"json": {**link, "relationship": "Con"}}),
        "confirm": ("POST", "/sos/confirm-guardian", {"json": {"user_phone": STRANGER, "guardian_phone": USER}}),
        "unlink": ("POST", "/sos/unlink-guardian", {"json": link}),
        "history": ("GET", "/verify/history", {}),
        "report": (
            "POST",
            "/reports/submit",
            {
                "data": {
                    "entity_type": "phone_number",
                    "entity_value": "0900000798",
                    "incident_type": "PHISHING",
                    "description": "Gọi điện giả danh ngân hàng",
                },
                "files": {"evidence_image": ("bang-chung.png", image.getvalue(), "image/png")},
            },
        ),
        "dispute": (
            "POST",
            "/disputes/submit",
            {
                "json": {
                    "report_id": "khong-co",
                    "applicant_name": "Người Dùng",
                    "applicant_phone": USER,
                    "citizen_id": "000000000000",
                    "reason": "Số này là của tôi, bị báo nhầm",
                }
            },
        ),
    }


def _call(name, headers):
    method, path, kwargs = _signed_in_calls()[name]
    return client.request(method, f"/api/v1{path}", headers=headers, **kwargs)


@pytest.mark.parametrize("status, code", [("suspended", "ACCOUNT_SUSPENDED"), ("banned", "ACCOUNT_BANNED")])
def test_a_lock_applies_to_the_very_next_request(any_store, status, code):
    token = {"Authorization": f"Bearer {_login().json()['data']['access_token']}"}
    for name in _signed_in_calls():
        assert _call(name, token).status_code not in (401, 403), name

    assert _set_status(status, _in(days=7) if status == "suspended" else None).status_code == 200

    for name in _signed_in_calls():
        assert _error(_call(name, token)) == (403, code), name
    check = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": "0900000798"}, headers=token)
    assert check.status_code == 200

    assert _set_status("active").status_code == 200
    assert _me().status_code == 200


def test_a_suspension_ends_by_itself_but_a_ban_does_not(any_store):
    _set_status("suspended", _in(minutes=5))
    assert _error(_login()) == (403, "ACCOUNT_SUSPENDED")
    assert _error(_me()) == (403, "ACCOUNT_SUSPENDED")

    _set_status("suspended", _in(minutes=-5))
    assert _login().status_code == 200
    assert _me().status_code == 200
    assert _family().status_code == 200

    _set_status("banned", _in(minutes=-5))
    assert _error(_login()) == (403, "ACCOUNT_BANNED")
    assert _error(_family()) == (403, "ACCOUNT_BANNED")

    _set_status("suspended")
    assert _error(_family()) == (403, "ACCOUNT_SUSPENDED")


def test_google_sign_in_follows_the_same_lock_rules(any_store, monkeypatch):
    info = {"email": "nguoi.dung.google@example.com", "sub": "google-701", "name": "Người Dùng Google"}
    monkeypatch.setattr(auth, "verify_google_id_token", lambda credential: info)

    def sign_in():
        return client.post("/api/v1/auth/google", json={"credential": "x" * 40})

    phone = sign_in().json()["data"]["user"]["phone"]
    assert phone.startswith("gg_")
    if any_store:
        any_store.rows[phone] = dict(USER_STORE[phone])

    _set_status("suspended", _in(minutes=5), phone)
    assert _error(sign_in()) == (403, "ACCOUNT_SUSPENDED")
    _set_status("suspended", _in(minutes=-5), phone)
    assert sign_in().status_code == 200
    _set_status("banned", phone=phone)
    assert _error(sign_in()) == (403, "ACCOUNT_BANNED")


@pytest.mark.parametrize("offset", ["Z", "+07:00", "+00"])
def test_the_end_of_a_suspension_is_compared_in_its_own_time_zone(offset):
    zone = timezone(timedelta(hours=7 if offset == "+07:00" else 0))
    for minutes, expected in ((3, "SUSPENDED"), (-3, None)):
        text = (datetime.now(zone) + timedelta(minutes=minutes)).strftime("%Y-%m-%d %H:%M:%S.%f") + offset
        assert account_status.account_lock({"status": "suspended", "suspended_until": text}) == expected


@pytest.mark.parametrize("value", ["ngày mai", "31/12/2027", "2027-13-45T00:00:00Z", "   "])
@pytest.mark.parametrize("status", ["suspended", "banned"])
def test_a_malformed_end_date_changes_nothing(any_store, status, value):
    assert _error(_set_status(status, value)) == (400, "INVALID_SUSPENDED_UNTIL")
    assert _me().status_code == 200
    assert (any_store.rows if any_store else USER_STORE)[USER]["status"] == "active"


def test_a_lock_that_was_not_saved_is_reported(database):
    assert _me().status_code == 200
    database.down = True
    assert _error(_set_status("banned")) == (503, "DATABASE_UNAVAILABLE")
    assert USER_STORE[USER]["status"] == "active"
    assert _me().status_code == 200


def _admin_calls():
    paths = client.get("/openapi.json").json()["paths"]
    calls = [(m.upper(), p.replace("{", "").replace("}", "")) for p, ops in paths.items() for m in ops if "/admin/" in p]
    assert len(calls) > 10
    return calls + [("GET", "/api/v1/reports"), ("GET", "/api/v1/disputes")]


@pytest.mark.parametrize(
    "change, code",
    [
        ({"role": "user"}, "ADMIN_REQUIRED"),
        ({"status": "banned"}, "ACCOUNT_BANNED"),
        ({"status": "suspended"}, "ACCOUNT_SUSPENDED"),
        (None, "ADMIN_REQUIRED"),
    ],
)
def test_an_old_admin_token_stops_working_on_every_admin_api(database, clock, change, code):
    headers = _bearer(ADMIN, "admin")
    assert client.get("/api/v1/admin/configs", headers=headers).status_code == 200
    if change:
        database.rows[ADMIN].update(change)
    else:
        del database.rows[ADMIN]
    clock.value += 61
    for method, path in _admin_calls():
        assert _error(client.request(method, path, headers=headers)) == (403, code), (method, path)


def test_a_former_admin_can_no_longer_act_for_other_people(database, clock):
    headers = _bearer(ADMIN, "admin")
    guardians = {"params": {"phone": USER}, "headers": headers}
    device = {"json": {"user_phone": USER, "fcm_token": "may-cua-nguoi-khac"}, "headers": headers}
    assert client.get("/api/v1/sos/guardians", **guardians).status_code == 200
    database.rows[ADMIN]["role"] = "user"
    clock.value += 61
    assert _error(client.get("/api/v1/sos/guardians", **guardians)) == (403, "SOS_IDENTITY_MISMATCH")
    assert _error(client.post("/api/v1/sos/register-device", **device)) == (403, "SOS_IDENTITY_MISMATCH")
    assert USER not in FcmAdapter.DEVICE_REGISTRY


def test_signing_in_always_reads_the_current_account(database):
    assert _login(ADMIN).json()["data"]["user"]["role"] == "admin"
    database.rows[ADMIN]["role"] = "user"
    assert _login(ADMIN).json()["data"]["user"]["role"] == "user"
    database.rows[ADMIN]["status"] = "banned"
    assert _error(_login(ADMIN)) == (403, "ACCOUNT_BANNED")
    assert _error(_family(ADMIN)) == (403, "ACCOUNT_BANNED")


def test_ten_requests_ask_the_database_once(database):
    for _ in range(10):
        assert _family().status_code == 200
    assert database.asked == [USER]
    _set_status("banned")
    assert _error(_family()) == (403, "ACCOUNT_BANNED")
    assert database.asked.count(USER) <= 2


def test_a_status_edited_in_the_database_applies_within_a_minute(database, clock):
    assert _family().status_code == 200
    assert _me().status_code == 200
    database.rows[USER]["status"] = "banned"
    clock.value += 61
    assert _error(_family()) == (403, "ACCOUNT_BANNED")
    assert _error(_login()) == (403, "ACCOUNT_BANNED")
    database.rows[USER]["status"] = "active"
    clock.value += 61
    assert _me().status_code == 200


def test_a_slow_lookup_cannot_undo_a_newer_lock(database, monkeypatch):
    def locked_meanwhile(phone):
        account_status.remember_account(phone, _account(phone, status="banned"))
        return _account(phone)

    monkeypatch.setattr(SupabasePgStore, "fetch_account", locked_meanwhile)
    for _ in range(2):
        assert _error(_family()) == (403, "ACCOUNT_BANNED")


def test_a_database_outage_keeps_the_last_known_status(database, clock):
    database.rows[RELATIVE]["status"] = "banned"
    assert _family().status_code == 200
    assert _error(_family(RELATIVE)) == (403, "ACCOUNT_BANNED")
    clock.value += 3600
    database.down = True
    assert _family().status_code == 200
    assert _me().status_code == 200
    assert _family(STRANGER).status_code == 200
    assert _sos("MANUAL_BUTTON", sender=STRANGER).status_code == 200
    assert client.get("/api/v1/admin/configs", headers=_bearer(ADMIN, "admin")).status_code == 200
    assert _error(_family(RELATIVE)) == (403, "ACCOUNT_BANNED")
    assert _error(_sos("MANUAL_BUTTON", sender=RELATIVE)) == (403, "ACCOUNT_BANNED")


def test_reading_an_account_tells_a_missing_row_from_an_error(monkeypatch):
    outcome = SimpleNamespace(row=None, error=None)

    class _Cursor:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def cursor(self):
            return self

        def execute(self, sql, params):
            if outcome.error:
                raise outcome.error

        def fetchone(self):
            return outcome.row

    @contextmanager
    def _connection(*_, **__):
        yield _Cursor()

    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", _connection)
    outcome.error = ConnectionError("database is down")
    assert account_status.account_state(USER) is None
    outcome.error = None
    assert account_status.account_state(USER) == {}
    outcome.row = {"role": "user", "status": "banned", "suspended_until": None}
    assert account_status.account_state(STRANGER) == outcome.row


@pytest.mark.parametrize("signed_in", [True, False])
def test_a_locked_sender_keeps_automatic_sos_only(any_store, signed_in):
    headers = _bearer() if signed_in else None
    sos_module.GUARDIAN_LINKS[USER] = [{"guardian_phone": RELATIVE, "is_confirmed": True, "can_receive_sos": True}]
    assert _sos("MANUAL_BUTTON", headers).status_code == 200
    _set_status("banned")

    for incident_type in AUTO_TYPES:
        res = _sos(incident_type, headers)
        assert res.status_code == 200, res.text
        assert len(res.json()["deliveries"]) == 1
    sent = len(sos_module.SOS_EVENTS_LOG)
    for incident_type in ("MANUAL_BUTTON", "OTHER"):
        res = _sos(incident_type, headers)
        assert _error(res) == (403, "ACCOUNT_BANNED")
        assert "gọi thẳng cho người thân" in res.json()["detail"]["message"]
    assert len(sos_module.SOS_EVENTS_LOG) == sent

    _set_status("suspended", _in(minutes=-5))
    assert _sos("MANUAL_BUTTON", headers).status_code == 200


def test_automatic_sos_never_waits_for_the_account_check(database):
    database.down = True
    for headers in (None, _bearer(), _bearer(role="admin")):
        for incident_type in AUTO_TYPES:
            assert _sos(incident_type, headers).status_code == 200
    assert database.asked == []


def test_sos_is_not_held_back_by_a_hanging_database(database, monkeypatch):
    release = threading.Event()
    monkeypatch.setattr(SupabasePgStore, "fetch_account", lambda phone: release.wait(10))
    monkeypatch.setattr(account_status, "QUICK_CHECK_SEC", 0.1)
    started = time.monotonic()
    try:
        assert _sos("MANUAL_BUTTON").status_code == 200
        assert _sos(AUTO_TYPES[0], _bearer(ADMIN, "admin")).status_code == 200
        account_status._known[USER] = (0.0, {"role": "user", "status": "banned", "suspended_until": None})
        assert _error(_sos("MANUAL_BUTTON")) == (403, "ACCOUNT_BANNED")
        assert time.monotonic() - started < 5
    finally:
        release.set()


def test_a_refused_sos_does_not_start_the_ten_second_cooldown(monkeypatch):
    USER_STORE[USER] = _account(USER, status="banned")
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: None))
    monkeypatch.setattr(FcmAdapter, "get_firebase_app", classmethod(lambda cls: None))
    monkeypatch.setattr(sos_module, "_RECENT_SOS_COOLDOWN", {})
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    assert _error(_sos("MANUAL_BUTTON")) == (403, "ACCOUNT_BANNED")
    USER_STORE[USER]["status"] = "active"
    assert _sos("MANUAL_BUTTON").status_code == 200
    assert _sos("MANUAL_BUTTON").status_code == 429


@pytest.mark.parametrize("require_sos_auth", [False, True])
def test_a_locked_account_still_receives_sos(any_store, monkeypatch, require_sos_auth):
    monkeypatch.setattr(settings, "SOS_REQUIRE_AUTH", require_sos_auth)
    _set_status("banned")
    device = {"user_phone": USER, "fcm_token": "may-cua-toi", "device_state": "OFFLINE"}
    assert client.post("/api/v1/sos/register-device", json=device, headers=_bearer()).status_code == 200
    push = {"phone": USER, "subscription": PUSH_SUB}
    assert client.post("/api/v1/push/web/subscribe", json=push, headers=_bearer()).status_code == 200

    sos_module.GUARDIAN_LINKS[RELATIVE] = [{"guardian_phone": USER, "is_confirmed": True, "can_receive_sos": True}]
    try:
        deliveries = _sos("MANUAL_BUTTON", _bearer(RELATIVE), sender=RELATIVE).json()["deliveries"]
    finally:
        del sos_module.GUARDIAN_LINKS[RELATIVE]
    assert (deliveries[0]["guardian_phone"], deliveries[0]["delivery_status"]) == (USER, "PENDING")

    off = {"phone": USER, "endpoint": PUSH_SUB["endpoint"]}
    assert client.post("/api/v1/push/web/unsubscribe", json=off, headers=_bearer()).json()["data"]["removed"]


def test_signing_up_does_not_lift_the_lock_on_an_invited_number(database):
    database.rows[STRANGER] = _account(STRANGER, hashed_password="unclaimed_mobile_account", status="banned")
    body = {"full_name": "Người Dùng", "phone": STRANGER, "password": PASSWORD}
    assert _error(client.post("/api/v1/auth/register", json=body)) == (403, "ACCOUNT_BANNED")
    assert STRANGER not in USER_STORE
    database.rows[STRANGER]["status"] = "active"
    assert client.post("/api/v1/auth/register", json=body).status_code == 201


def test_a_token_without_an_account_works_as_before(database):
    assert _family(STRANGER).status_code == 200
    assert client.get("/api/v1/verify/history", headers=_bearer(STRANGER)).status_code == 200
    assert client.get("/api/v1/sos/guardians", params={"phone": USER}, headers=_bearer(STRANGER, "admin")).status_code == 200
    assert _error(client.get("/api/v1/admin/configs", headers=_bearer(STRANGER, "admin"))) == (403, "ADMIN_REQUIRED")
