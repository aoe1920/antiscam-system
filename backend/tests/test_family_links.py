from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import sos as sos_module
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.repositories import LookupRepository, normalize_user_key

client = TestClient(app)


def _bearer(phone: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': f'u-{phone}', 'phone': phone, 'role': role})}"}


def _links(phone: str, headers: dict | None = None):
    return client.get("/api/v1/sos/guardians", params={"phone": phone}, headers=headers or {})


def test_family_links_listed_from_both_sides_then_confirmed_and_unlinked():
    ward, guardian = "0933100200", "0933100201"
    res = client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": ward, "guardian_phone": guardian, "relationship": "Con trai"},
    )
    assert res.status_code == 200

    mine = _links(ward).json()["data"]
    assert mine["phone"] == ward
    assert [(g["phone"], g["relationship"], g["is_confirmed"]) for g in mine["guardians"]] == [(guardian, "Con trai", False)]
    assert mine["wards"] == []

    theirs = _links(guardian).json()["data"]
    assert theirs["guardians"] == []
    assert [(w["phone"], w["relationship"], w["is_confirmed"]) for w in theirs["wards"]] == [(ward, "Con trai", False)]

    assert client.post("/api/v1/sos/confirm-guardian", json={"user_phone": ward, "guardian_phone": guardian}).status_code == 200
    assert _links(ward).json()["data"]["guardians"][0]["is_confirmed"] is True
    assert _links(guardian).json()["data"]["wards"][0]["is_confirmed"] is True

    gone = client.post("/api/v1/sos/unlink-guardian", json={"user_phone": ward, "guardian_phone": guardian})
    assert gone.status_code == 200
    assert gone.json()["data"]["removed"] is True
    assert _links(ward).json()["data"]["guardians"] == []
    assert _links(guardian).json()["data"]["wards"] == []

    again = client.post("/api/v1/sos/unlink-guardian", json={"user_phone": ward, "guardian_phone": guardian})
    assert again.status_code == 404
    assert again.json()["detail"]["code"] == "GUARDIAN_LINK_NOT_FOUND"


def test_family_links_show_registered_names_without_database():
    client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0912345678", "guardian_phone": "0933100150", "relationship": "Em"},
    )
    data = _links("0933100150").json()["data"]
    assert data["wards"][0]["full_name"] == "Test User"
    assert _links("0912345678").json()["data"]["guardians"][-1]["full_name"] is None
    client.post("/api/v1/sos/unlink-guardian", json={"user_phone": "0912345678", "guardian_phone": "0933100150"})


def test_family_links_accepts_international_format_and_rejects_bad_phone():
    client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0933100300", "guardian_phone": "0933100301", "relationship": "Mẹ"},
    )
    data = _links("+84 933 100 300").json()["data"]
    assert data["phone"] == "0933100300"
    assert data["guardians"][0]["phone"] == "0933100301"
    bad = _links("12345abcde")
    assert bad.status_code == 400
    assert bad.json()["detail"]["code"] == "INVALID_PHONE_NUMBER"


def test_unlink_only_removes_the_named_pair():
    ward = "0933100400"
    for g in ("0933100401", "0933100402"):
        client.post("/api/v1/sos/link-guardian", json={"user_phone": ward, "guardian_phone": g, "relationship": "Anh"})
    client.post("/api/v1/sos/unlink-guardian", json={"user_phone": ward, "guardian_phone": "0933100401"})
    assert [g["phone"] for g in _links(ward).json()["data"]["guardians"]] == ["0933100402"]


def test_family_links_identity_checks_with_bearer_token():
    ward, guardian, stranger = "0933100500", "0933100501", "0933100599"
    client.post("/api/v1/sos/link-guardian", json={"user_phone": ward, "guardian_phone": guardian, "relationship": "Bố"})

    assert _links(ward, _bearer(ward)).status_code == 200
    denied = _links(ward, _bearer(stranger))
    assert denied.status_code == 403
    assert denied.json()["detail"]["code"] == "SOS_IDENTITY_MISMATCH"
    assert _links(ward, _bearer("0900000001", role="admin")).status_code == 200

    self_confirm = client.post(
        "/api/v1/sos/confirm-guardian",
        json={"user_phone": ward, "guardian_phone": guardian},
        headers=_bearer(ward),
    )
    assert self_confirm.status_code == 403
    assert _links(ward).json()["data"]["guardians"][0]["is_confirmed"] is False

    ok = client.post(
        "/api/v1/sos/confirm-guardian",
        json={"user_phone": ward, "guardian_phone": guardian},
        headers=_bearer(guardian),
    )
    assert ok.status_code == 200

    blocked = client.post(
        "/api/v1/sos/unlink-guardian",
        json={"user_phone": ward, "guardian_phone": guardian},
        headers=_bearer(stranger),
    )
    assert blocked.status_code == 403
    by_guardian = client.post(
        "/api/v1/sos/unlink-guardian",
        json={"user_phone": ward, "guardian_phone": guardian},
        headers=_bearer(guardian),
    )
    assert by_guardian.status_code == 200


def test_family_links_requires_token_when_sos_auth_enabled(monkeypatch):
    monkeypatch.setattr(settings, "SOS_REQUIRE_AUTH", True)
    res = _links("0933100600")
    assert res.status_code == 401
    assert res.json()["detail"]["code"] == "SOS_AUTH_REQUIRED"
    assert _links("0933100600", _bearer("0933100600")).status_code == 200


def test_family_links_prefers_database_rows(monkeypatch):
    rows = {
        "guardians": [
            {"phone": "0933100701", "full_name": "Nguyễn Văn A", "relationship": "Con", "is_confirmed": True, "can_receive_sos": True, "created_at": "2026-12-01"}
        ],
        "wards": [
            {"phone": "0933100702", "full_name": "SmartGuard 0702", "relationship": "Mẹ", "is_confirmed": False, "can_receive_sos": True, "created_at": "2026-12-02"}
        ],
    }
    seen = []
    monkeypatch.setattr(SupabasePgStore, "list_family_links", classmethod(lambda cls, phone: seen.append(phone) or rows))
    data = _links("0933100700").json()["data"]
    assert seen == ["0933100700"]
    assert data["guardians"] == [
        {"phone": "0933100701", "full_name": "Nguyễn Văn A", "relationship": "Con", "is_confirmed": True, "can_receive_sos": True, "created_at": "2026-12-01"}
    ]
    assert data["wards"][0]["phone"] == "0933100702"
    assert data["wards"][0]["is_confirmed"] is False


def test_unlink_succeeds_when_only_database_has_the_link(monkeypatch):
    monkeypatch.setattr(SupabasePgStore, "delete_family_guardian", classmethod(lambda cls, u, g: True))
    sos_module.GUARDIAN_LINKS.pop("0933100800", None)
    res = client.post("/api/v1/sos/unlink-guardian", json={"user_phone": "0933100800", "guardian_phone": "0933100801"})
    assert res.status_code == 200


def test_normalize_user_key():
    assert normalize_user_key("+84 912 345 678") == "0912345678"
    assert normalize_user_key("84912345678") == "0912345678"
    assert normalize_user_key("0912.345.678") == "0912345678"
    assert normalize_user_key(" usr-abc ") == "usr-abc"
    assert normalize_user_key("3f1c2a8e-0000-4000-8000-000000000001") == "3f1c2a8e-0000-4000-8000-000000000001"
    assert normalize_user_key("") is None
    assert normalize_user_key("   ") is None
    assert normalize_user_key(None) is None


def test_history_shared_between_app_and_web_by_phone():
    client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "0987654321", "user_id": "+84 933 100 900", "channel": "MOBILE"},
    )
    client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "bank_account", "value": "1029384756", "user_id": "0933100900", "channel": "WEB"},
    )
    client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "0911111111", "user_id": "0933100999", "channel": "WEB"},
    )
    hist = client.get("/api/v1/verify/history", params={"user_id": "0933 100 900"}).json()["data"]
    assert [h["entity_value"] for h in hist[:2]] == ["1029384756", "0987654321"]
    assert all(h["user_id"] == "0933100900" for h in hist)


def test_history_record_keeps_user_key_for_database_insert(monkeypatch):
    sent = []
    monkeypatch.setattr(SupabasePgStore, "insert_lookup_history", classmethod(lambda cls, entry: sent.append(entry)))
    LookupRepository.save("phone_number", "0987654321", 40.0, "HIGH_RISK", {}, channel="WEB", user_id="+84933100950")
    assert sent[-1]["user_id"] == "0933100950"
