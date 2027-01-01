import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import sos as sos_module
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.repositories import LookupRepository, normalize_user_key
from backend.app.services.web_push_service import WebPushService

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

    mine = _links(ward, _bearer(ward)).json()["data"]
    assert mine["phone"] == ward
    assert [(g["phone"], g["relationship"], g["is_confirmed"]) for g in mine["guardians"]] == [(guardian, "Con trai", False)]
    assert mine["wards"] == []

    theirs = _links(guardian, _bearer(guardian)).json()["data"]
    assert theirs["guardians"] == []
    assert [(w["phone"], w["relationship"], w["is_confirmed"]) for w in theirs["wards"]] == [(ward, "Con trai", False)]

    assert client.post("/api/v1/sos/confirm-guardian", json={"user_phone": ward, "guardian_phone": guardian}).status_code == 200
    assert _links(ward, _bearer(ward)).json()["data"]["guardians"][0]["is_confirmed"] is True
    assert _links(guardian, _bearer(guardian)).json()["data"]["wards"][0]["is_confirmed"] is True

    gone = client.post("/api/v1/sos/unlink-guardian", json={"user_phone": ward, "guardian_phone": guardian})
    assert gone.status_code == 200
    assert gone.json()["data"]["removed"] is True
    assert _links(ward, _bearer(ward)).json()["data"]["guardians"] == []
    assert _links(guardian, _bearer(guardian)).json()["data"]["wards"] == []

    again = client.post("/api/v1/sos/unlink-guardian", json={"user_phone": ward, "guardian_phone": guardian})
    assert again.status_code == 404
    assert again.json()["detail"]["code"] == "GUARDIAN_LINK_NOT_FOUND"


def test_family_links_show_registered_names_without_database():
    client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0912345678", "guardian_phone": "0933100150", "relationship": "Em"},
    )
    data = _links("0933100150", _bearer("0933100150")).json()["data"]
    assert data["wards"][0]["full_name"] == "Test User"
    assert _links("0912345678", _bearer("0912345678")).json()["data"]["guardians"][-1]["full_name"] is None
    client.post("/api/v1/sos/unlink-guardian", json={"user_phone": "0912345678", "guardian_phone": "0933100150"})


def test_family_links_accepts_international_format_and_rejects_bad_phone():
    client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0933100300", "guardian_phone": "0933100301", "relationship": "Mẹ"},
    )
    data = _links("+84 933 100 300", _bearer("0933100300")).json()["data"]
    assert data["phone"] == "0933100300"
    assert data["guardians"][0]["phone"] == "0933100301"
    bad = _links("12345abcde", _bearer("0933100300"))
    assert bad.status_code == 400
    assert bad.json()["detail"]["code"] == "INVALID_PHONE_NUMBER"


def test_unlink_only_removes_the_named_pair():
    ward = "0933100400"
    for g in ("0933100401", "0933100402"):
        client.post("/api/v1/sos/link-guardian", json={"user_phone": ward, "guardian_phone": g, "relationship": "Anh"})
    client.post("/api/v1/sos/unlink-guardian", json={"user_phone": ward, "guardian_phone": "0933100401"})
    assert [g["phone"] for g in _links(ward, _bearer(ward)).json()["data"]["guardians"]] == ["0933100402"]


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
    assert _links(ward, _bearer(ward)).json()["data"]["guardians"][0]["is_confirmed"] is False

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
    data = _links("0933100700", _bearer("0933100700")).json()["data"]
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


@pytest.mark.parametrize("require_sos_auth", [False, True])
@pytest.mark.parametrize("headers", [{}, {"Authorization": ""}, {"Authorization": "   "}])
@pytest.mark.parametrize("phone", ["0933100210", "12345abcde", "123"])
def test_guardians_requires_auth_header_before_phone_validation(monkeypatch, require_sos_auth, headers, phone):
    monkeypatch.setattr(settings, "SOS_REQUIRE_AUTH", require_sos_auth)
    sos_module.GUARDIAN_LINKS["0933100210"] = [
        {"guardian_phone": "0933100211", "relationship": "Mẹ", "is_confirmed": True, "can_receive_sos": True}
    ]
    try:
        res = _links(phone, headers)
        assert res.status_code == 401
        assert "data" not in res.json()
    finally:
        sos_module.GUARDIAN_LINKS.pop("0933100210", None)


def test_guardians_rejects_bad_expired_and_wrong_scheme_tokens():
    good = _bearer("0933100215")["Authorization"]
    expired = f"Bearer {create_access_token({'sub': 'u-exp', 'phone': '0933100215', 'role': 'user'}, expires_delta=-5)}"
    bad_headers = [
        "abc",
        "Basic abc",
        good.replace("Bearer ", "Digest "),
        "Bearer ",
        "Bearer forged.token.value",
        good[:-3] + "AAA",
        expired,
    ]
    for auth_val in bad_headers:
        for phone in ("0933100215", "12345abcde"):
            res = _links(phone, {"Authorization": auth_val})
            assert res.status_code == 401, (auth_val, phone, res.text)
            assert "data" not in res.json()


def test_guardians_forbids_other_users_including_linked_family_with_identical_response():
    ward, guardian, stranger, empty_phone = "0933100220", "0933100221", "0933100228", "0933100229"
    client.post("/api/v1/sos/link-guardian", json={"user_phone": ward, "guardian_phone": guardian, "relationship": "Con"})
    client.post("/api/v1/sos/confirm-guardian", json={"user_phone": ward, "guardian_phone": guardian})
    try:
        by_guardian = _links(ward, _bearer(guardian))
        by_ward = _links(guardian, _bearer(ward))
        by_stranger_with_data = _links(ward, _bearer(stranger))
        by_stranger_without_data = _links(empty_phone, _bearer(stranger))

        for res in (by_guardian, by_ward, by_stranger_with_data, by_stranger_without_data):
            assert res.status_code == 403
            assert "data" not in res.json()
        assert by_stranger_with_data.json() == by_stranger_without_data.json()
        assert by_guardian.json() == by_stranger_without_data.json()

        owner_res = _links(ward, _bearer(ward))
        admin_res = _links(ward, _bearer("0900000001", role="admin"))
        assert owner_res.status_code == 200
        assert admin_res.status_code == 200
        assert owner_res.json()["data"]["guardians"][0]["phone"] == guardian
        assert owner_res.json()["data"]["wards"] == []
        assert admin_res.json()["data"] == owner_res.json()["data"]
    finally:
        sos_module.GUARDIAN_LINKS.pop(ward, None)


def test_legacy_sos_endpoints_keep_working_without_token_and_flag_stays_off():
    assert settings.SOS_REQUIRE_AUTH is False
    ward, guardian = "0933100240", "0933100241"
    try:
        assert client.post("/api/v1/sos/link-guardian", json={"user_phone": ward, "guardian_phone": guardian, "relationship": "Bố"}).status_code == 200
        assert client.post("/api/v1/sos/confirm-guardian", json={"user_phone": ward, "guardian_phone": guardian}).status_code == 200
        assert client.post("/api/v1/sos/register-device", json={"user_phone": guardian, "fcm_token": "fcm_legacy_ok_1234", "device_state": "OFFLINE"}).status_code == 200
        trig = client.post("/api/v1/sos/trigger", json={"user_id": ward, "suspicious_entity": "0933100298", "credit_score": 10.0})
        assert trig.status_code == 200
        assert trig.json()["deliveries"][0]["delivery_status"] == "PENDING"
        assert client.post("/api/v1/sos/unlink-guardian", json={"user_phone": ward, "guardian_phone": guardian}).status_code == 200
    finally:
        sos_module.GUARDIAN_LINKS.pop(ward, None)
        FcmAdapter.DEVICE_REGISTRY.pop(guardian, None)


def test_sos_trigger_without_token_masks_response_handles_collisions_and_keeps_internal_phones(monkeypatch):
    ward = "0933100230"
    g_collide_1, g_collide_2, g_other = "0933100231", "0933200231", "0933100232"
    guardians = [g_collide_1, g_collide_2, g_other]

    saved_alerts = []
    web_push_targets = []
    fcm_seen_phones = []
    monkeypatch.setattr(SupabasePgStore, "insert_sos_alert", classmethod(lambda cls, **kw: saved_alerts.append(kw)))
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", "BPublicKey")
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", "private")

    def fake_send_one(cls, sub, data):
        web_push_targets.append(sub["endpoint"])
        return None

    monkeypatch.setattr(WebPushService, "_send_one", classmethod(fake_send_one))

    orig_dispatch = FcmAdapter.dispatch_sos

    def spy_dispatch(cls, alert_id, guardians, payload, **known):
        fcm_seen_phones.extend(g["guardian_phone"] for g in guardians if g.get("is_confirmed"))
        return orig_dispatch(alert_id=alert_id, guardians=guardians, payload=payload, **known)

    monkeypatch.setattr(FcmAdapter, "dispatch_sos", classmethod(spy_dispatch))

    try:
        sos_module.SOS_EVENTS_LOG.clear()
        for g in guardians:
            assert client.post("/api/v1/sos/link-guardian", json={"user_phone": ward, "guardian_phone": g, "relationship": "Nhà"}).status_code == 200
            assert client.post("/api/v1/sos/confirm-guardian", json={"user_phone": ward, "guardian_phone": g}).status_code == 200
            FcmAdapter.register_device(g, f"fcm_tok_{g}", "OFFLINE")
            WebPushService.subscribe(g, f"https://push.example/{g}", "B" * 87, "a" * 22)

        res = client.post("/api/v1/sos/trigger", json={"user_id": ward, "suspicious_entity": "0933100299", "credit_score": 5.0})
        assert res.status_code == 200
        raw_text = res.text
        for g in guardians:
            assert g not in raw_text

        deliveries = res.json()["deliveries"]
        fcm_masked = [d["guardian_phone"] for d in deliveries if d.get("channel") != "WEB_PUSH"]
        web_masked = [d["guardian_phone"] for d in deliveries if d.get("channel") == "WEB_PUSH"]

        assert len(fcm_masked) == 3 and len(web_masked) == 3
        assert fcm_masked == web_masked
        assert len(set(fcm_masked)) == 3
        assert fcm_masked[0] != fcm_masked[1]
        assert fcm_masked[0].startswith("093****231") and fcm_masked[1].startswith("093****231")
        assert fcm_masked[2] == "093****232"

        assert sorted(fcm_seen_phones) == sorted(guardians)
        assert sorted(web_push_targets) == sorted(f"https://push.example/{g}" for g in guardians)
        assert len(saved_alerts) == 1
        assert sorted({d["guardian_phone"] for d in saved_alerts[0]["deliveries"]}) == sorted(guardians)
        assert sorted({d["guardian_phone"] for d in sos_module.SOS_EVENTS_LOG[-1]["deliveries"]}) == sorted(guardians)

        authed = client.post(
            "/api/v1/sos/trigger",
            json={"user_id": ward, "suspicious_entity": "0933100299", "credit_score": 5.0},
            headers=_bearer(ward),
        )
        assert authed.status_code == 200
        authed_phones = sorted({d["guardian_phone"] for d in authed.json()["deliveries"]})
        assert authed_phones == sorted(guardians)
    finally:
        sos_module.GUARDIAN_LINKS.pop(ward, None)
        for g in guardians:
            FcmAdapter.DEVICE_REGISTRY.pop(g, None)
            WebPushService.MEMORY.pop(g, None)
