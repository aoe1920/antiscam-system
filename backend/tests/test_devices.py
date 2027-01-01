import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints.sos import GUARDIAN_LINKS
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import fcm_service
from backend.app.services.fcm_service import MAX_DEVICES, FcmAdapter

client = TestClient(app)

WARD, GUARDIAN, OTHER = "0900000501", "0900000502", "0900000503"


@pytest.fixture(autouse=True)
def clean_state():
    FcmAdapter.DEVICE_REGISTRY.clear()
    GUARDIAN_LINKS[WARD] = [{"guardian_phone": GUARDIAN, "relationship": "Con", "is_confirmed": True, "can_receive_sos": True}]
    yield
    FcmAdapter.DEVICE_REGISTRY.clear()
    GUARDIAN_LINKS.pop(WARD, None)


@pytest.fixture
def reached(monkeypatch):
    """Tokens that received an SOS."""
    sent = []
    monkeypatch.setattr(FcmAdapter, "get_firebase_app", classmethod(lambda cls: object()))
    monkeypatch.setattr(fcm_service.messaging, "send", lambda message, app=None: sent.append(message.token) or "id")

    def sos():
        sent.clear()
        monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
        guardians = GUARDIAN_LINKS[WARD]
        FcmAdapter.dispatch_sos("sos_1", guardians, {"user_id": WARD, "suspicious_entity": "0900000999", "credit_score": 5})
        return sorted(sent)

    return sos


def _bearer(phone, role="user"):
    return {"Authorization": f"Bearer {create_access_token({'sub': f'u-{phone}', 'phone': phone, 'role': role})}"}


def _register(token, phone=GUARDIAN, **extra):
    res = client.post("/api/v1/sos/register-device", json={"user_phone": phone, "fcm_token": token, **extra})
    assert res.status_code == 200, res.text
    return res.json()["data"]


def _sign_out(token, phone=GUARDIAN, headers=None):
    body = {"user_phone": phone, "fcm_token": token}
    return client.post("/api/v1/sos/unregister-device", json=body, headers=_bearer(phone) if headers is None else headers)


def test_a_signed_out_phone_gets_no_sos_and_the_other_phone_still_does(reached):
    _register("token-one", device_id="install-one")
    _register("token-two", device_id="install-two")
    assert reached() == ["token-one", "token-two"]
    assert _sign_out("token-one").json()["data"] == {"user_phone": GUARDIAN, "removed": True}
    assert reached() == ["token-two"]


def test_signing_out_twice_is_not_an_error():
    _register("token-one", device_id="install-one")
    _sign_out("token-one")
    again = _sign_out("token-one")
    assert (again.status_code, again.json()["data"]["removed"]) == (200, False)


def test_only_the_account_owner_can_sign_a_phone_out(reached):
    _register("token-one", device_id="install-one")
    assert _sign_out("token-one", headers={}).status_code == 401
    assert _sign_out("token-one", headers=_bearer(OTHER)).status_code == 403
    assert _sign_out("token-one", headers=_bearer("0900000001", "admin")).status_code == 403
    assert _sign_out("token-one", phone=OTHER).json()["data"]["removed"] is False
    assert reached() == ["token-one"]


def test_a_phone_that_changes_account_gets_sos_for_the_new_account_only(reached):
    _register("token-one", device_id="install-one")
    _register("token-one", phone=OTHER, device_id="install-one")
    assert reached() == []
    assert [d["fcm_token"] for d in FcmAdapter.get_registered_devices(OTHER)] == ["token-one"]


def test_a_new_token_replaces_the_old_one_of_the_same_phone(reached):
    _register("token-old", device_id="install-one")
    _register("token-new", device_id="install-one")
    assert reached() == ["token-new"]


def test_an_app_that_sends_no_device_id_keeps_one_phone_per_account(reached):
    _register("token-app-moi", device_id="install-one")
    first = _register("token-cu-1")
    assert (first["device_id"], first["capabilities"]) == (None, [])
    _register("token-cu-2")
    assert reached() == ["token-app-moi", "token-cu-2"]


def test_an_account_keeps_a_limited_number_of_phones():
    for n in range(MAX_DEVICES + 2):
        _register(f"token-{n}", device_id=f"install-{n}")
    kept = [d["fcm_token"] for d in FcmAdapter.get_registered_devices(GUARDIAN)]
    assert kept == [f"token-{n}" for n in range(MAX_DEVICES + 1, 1, -1)]


def test_only_known_message_types_are_remembered():
    assert _register("token-one", capabilities=["family_invite", "SOMETHING_ELSE"])["capabilities"] == ["FAMILY_INVITE"]


def test_a_token_firebase_no_longer_knows_is_forgotten(monkeypatch):
    def gone(message, app=None):
        raise fcm_service.messaging.UnregisteredError("gone")

    _register("token-one", device_id="install-one")
    monkeypatch.setattr(FcmAdapter, "_firebase", classmethod(lambda cls: object()))
    monkeypatch.setattr(FcmAdapter, "get_firebase_app", classmethod(lambda cls: object()))
    monkeypatch.setattr(fcm_service.messaging, "send", gone)
    monkeypatch.setattr(fcm_service.AsyncTaskQueue, "fire_and_forget", lambda fn, *args: fn(*args))
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    deliveries = FcmAdapter.dispatch_sos("sos_1", GUARDIAN_LINKS[WARD], {"user_id": WARD, "suspicious_entity": "x", "credit_score": 5})
    assert [d["delivery_status"] for d in deliveries] == ["FAILED"]
    assert FcmAdapter.DEVICE_REGISTRY[GUARDIAN] == []


def test_an_sos_says_that_it_is_an_sos(monkeypatch):
    sent = []
    _register("token-one")
    monkeypatch.setattr(FcmAdapter, "get_firebase_app", classmethod(lambda cls: object()))
    monkeypatch.setattr(fcm_service.messaging, "send", lambda message, app=None: sent.append(message.data) or "id")
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    FcmAdapter.dispatch_sos("sos_1", GUARDIAN_LINKS[WARD], {"user_id": WARD, "suspicious_entity": "x", "credit_score": 5})
    assert (sent[0]["type"], sent[0]["user_id"], sent[0]["credit_score"]) == ("SOS", WARD, "5")
