import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.api.v1.endpoints.sos import REGIONAL_ALERTS
from backend.app.core.area import hide_contacts, in_vietnam, public_point
from backend.app.main import app
from backend.app.services import fcm_service
from backend.app.services.fcm_service import AREA_ALERT_TOPIC, FcmAdapter
from backend.app.services.repositories import OutboxSyncService
from backend.tests.test_write_errors import _png

client = TestClient(app)

HA_NOI = (21.028511, 105.854167)
HCM = (10.776889, 106.700806)
OLD_DEFAULT = (10.762622, 106.682333)


@pytest.fixture(autouse=True)
def clean_state():
    reports, alerts = list(REPORT_STORE), list(REGIONAL_ALERTS)
    yield
    REPORT_STORE[:] = reports
    REGIONAL_ALERTS[:] = alerts
    OutboxSyncService.OUTBOX_QUEUE.clear()


@pytest.fixture
def pushed(monkeypatch):
    """Every message handed to Firebase."""
    sent = []
    monkeypatch.setattr(FcmAdapter, "_firebase", classmethod(lambda cls: object()))
    monkeypatch.setattr(fcm_service.messaging, "send", lambda message, app=None: sent.append(message) or "id")
    return sent


def _submit(value="0900000471", description="Bị ép chuyển tiền cọc phòng trọ", **place):
    return client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "phone_number",
            "entity_value": value,
            "incident_type": "DEPOSIT_SCAM",
            "description": description,
            **place,
        },
        files={"evidence_image": ("a.png", _png(), "image/png")},
    )


def _new_report(**kwargs):
    res = _submit(**kwargs)
    assert res.status_code == 201, res.text
    return res.json()["data"]["report_id"]


def _moderate(report_id, decision="APPROVED", **body):
    return client.post(f"/api/v1/admin/reports/{report_id}/moderate", json={"decision": decision, **body})


def _near(place, radius_km=3):
    res = client.get("/api/v1/alerts/nearby", params={"lat": place[0], "lng": place[1], "radius_km": radius_km})
    assert res.status_code == 200, res.text
    return res.json()["data"]


def _code(res):
    return res.status_code, res.json()["detail"]["code"]


def test_an_approved_report_from_ha_noi_alerts_ha_noi_only():
    report_id = _new_report(lat=HA_NOI[0], lng=HA_NOI[1])
    assert _moderate(report_id).json()["data"]["area_alert"]["id"] == report_id
    assert report_id in [a["id"] for a in _near(HA_NOI)]
    assert report_id not in [a["id"] for a in _near(OLD_DEFAULT, 50)]


def test_a_report_without_a_place_is_approved_and_creates_no_area_alert(pushed):
    report_id = _new_report()
    res = _moderate(report_id)
    assert (res.status_code, res.json()["data"]["status"], res.json()["data"]["area_alert"]) == (200, "APPROVED", None)
    assert all(a["id"] != report_id for a in REGIONAL_ALERTS)
    assert pushed == []


def test_the_reporter_is_told_whether_a_place_was_saved():
    assert _submit(lat=HCM[0], lng=HCM[1]).json()["data"]["has_location"] is True
    assert _submit().json()["data"]["has_location"] is False


@pytest.mark.parametrize(
    "place, code",
    [
        ({"lat": 91, "lng": 105}, "INVALID_LOCATION"),
        ({"lat": 21, "lng": 181}, "INVALID_LOCATION"),
        ({"lat": "nan", "lng": 105}, "INVALID_LOCATION"),
        ({"lat": 21.02}, "INCOMPLETE_LOCATION"),
        ({"lng": 105.85}, "INCOMPLETE_LOCATION"),
        ({"lat": 11.5564, "lng": 104.9282}, "LOCATION_OUTSIDE_VIETNAM"),
        ({"lat": 0, "lng": 0}, "LOCATION_OUTSIDE_VIETNAM"),
    ],
)
def test_a_wrong_place_is_refused(place, code):
    before = len(REPORT_STORE)
    assert _code(_submit(**place)) == (400, code)
    assert len(REPORT_STORE) == before
    if place["lat" if "lat" in place else "lng"] != "nan":
        report_id = _new_report()
        assert _code(_moderate(report_id, **place)) == (400, code)
        assert next(r for r in REPORT_STORE if r["report_id"] == report_id)["status"] == "PENDING_VERIFICATION"


def test_an_administrator_sees_moves_and_removes_the_place():
    report_id = _new_report(lat=HA_NOI[0], lng=HA_NOI[1])
    listed = next(r for r in client.get("/api/v1/reports", headers=_admin()).json()["data"] if r["report_id"] == report_id)
    assert (listed["lat"], listed["lng"]) == HA_NOI

    _moderate(report_id, lat=HCM[0], lng=HCM[1])
    assert report_id in [a["id"] for a in _near(HCM)]
    assert report_id not in [a["id"] for a in _near(HA_NOI)]

    assert _moderate(report_id, remove_location=True).json()["data"]["area_alert"] is None
    assert report_id not in [a["id"] for a in _near(HCM)]


def _admin():
    from backend.app.core.security import create_access_token

    return {"Authorization": f"Bearer {create_access_token({'sub': 'usr-test-admin', 'phone': '0900000001', 'role': 'admin'})}"}


def test_a_rejected_report_leaves_the_map():
    report_id = _new_report(lat=HA_NOI[0], lng=HA_NOI[1])
    _moderate(report_id)
    _moderate(report_id, "REJECTED")
    assert report_id not in [a["id"] for a in _near(HA_NOI)]


def test_a_public_place_is_an_area_and_not_a_house():
    report_id = _new_report(lat=HA_NOI[0], lng=HA_NOI[1])
    _moderate(report_id)
    shown = next(a for a in _near(HA_NOI) if a["id"] == report_id)
    assert (shown["lat"], shown["lng"]) == (21.03, 105.85)
    # The distance is measured to the same rounded point, so it does not give the exact place away.
    assert shown["distance_meters"] > 200


def test_older_exact_alerts_are_rounded_when_they_are_shown():
    REGIONAL_ALERTS.insert(0, {"id": "old", "title": "Gọi 0900 000 472", "lat": HA_NOI[0], "lng": HA_NOI[1], "reported_at": "", "risk_level": "CRITICAL"})
    shown = next(a for a in _near(HA_NOI) if a["id"] == "old")
    assert (shown["lat"], shown["lng"]) == public_point(*HA_NOI)
    assert shown["title"] == "Gọi •••"


def test_every_recent_alert_is_listed_without_a_position():
    places = {_new_report(value=f"090000048{n}", lat=p[0], lng=p[1]) for n, p in enumerate((HA_NOI, HCM))}
    for report_id in places:
        _moderate(report_id)
    listed = client.get("/api/v1/alerts/nearby").json()["data"]
    assert places <= {a["id"] for a in listed}
    assert {a["distance_meters"] for a in listed} == {None}
    assert _code(client.get("/api/v1/alerts/nearby", params={"lat": 21})) == (400, "INCOMPLETE_LOCATION")


def test_an_approval_sends_one_message_to_the_topic(pushed):
    report_id = _new_report(
        description="Trần Văn A số 0900 000 471 bảo chuyển vào 1903 8129 4010 18", lat=HA_NOI[0], lng=HA_NOI[1]
    )
    assert _moderate(report_id).status_code == 200
    assert len(pushed) == 1
    message = pushed[0]
    assert (message.topic, message.token, message.notification) == (AREA_ALERT_TOPIC, None, None)
    assert message.data["type"] == "AREA_ALERT"
    assert (message.data["alert_id"], message.data["lat"], message.data["lng"]) == (report_id, "21.03", "105.85")
    assert message.data["radius_m"] == "3000"
    assert all(isinstance(v, str) for v in message.data.values())
    text = " ".join(message.data[k] for k in ("title", "body"))
    assert "Lừa đặt cọc" in text
    assert not any(secret in str(message.data) for secret in ("0900", "000 471", "8129", "Trần Văn A"))


def test_only_a_new_approval_sends_a_message(pushed):
    rejected = _new_report(value="0900000473", lat=HA_NOI[0], lng=HA_NOI[1])
    _moderate(rejected, "REJECTED")
    assert pushed == []

    report_id = _new_report(value="0900000474", lat=HA_NOI[0], lng=HA_NOI[1])
    _moderate(report_id, simulate_sync_failure=True)
    _moderate(report_id)
    _moderate(report_id, lat=HCM[0], lng=HCM[1])
    client.post("/api/v1/admin/outbox/retry")
    client.post("/api/v1/admin/outbox/retry", params={"force_all": True})
    assert [m.data["alert_id"] for m in pushed] == [report_id]


def test_a_firebase_error_does_not_stop_the_approval(monkeypatch):
    def down(message, app=None):
        raise RuntimeError("firebase is down")

    monkeypatch.setattr(FcmAdapter, "_firebase", classmethod(lambda cls: object()))
    monkeypatch.setattr(fcm_service.messaging, "send", down)
    report_id = _new_report(lat=HA_NOI[0], lng=HA_NOI[1])
    res = _moderate(report_id)
    assert (res.status_code, res.json()["data"]["status"]) == (200, "APPROVED")
    assert report_id in [a["id"] for a in _near(HA_NOI)]


@pytest.mark.parametrize(
    "place",
    [HA_NOI, HCM, (23.36, 105.32), (8.6, 104.72), (22.36, 102.26), (21.53, 107.97), (10.2167, 103.9667), (8.6833, 106.6),
     (12.89, 109.46), (18.39, 105.17), (13.77, 107.68), (10.7073, 105.1171), (16.53, 111.61), (8.645, 111.92)],
)
def test_places_in_viet_nam_are_accepted(place):
    assert in_vietnam(*place)


@pytest.mark.parametrize(
    "place",
    [(11.5564, 104.9282), (17.9757, 102.6331), (16.55, 104.75), (22.817, 108.3669), (20.044, 110.1999), (13.7563, 100.5018),
     (15.12, 105.8), (10.6, 104.18), (22.34, 106.85)],
)
def test_places_in_nearby_countries_are_refused(place):
    assert not in_vietnam(*place)


def test_numbers_and_addresses_are_hidden_in_public_text():
    assert hide_contacts("Gọi 0900.000.471, thư a.b@c.vn, STK 1903 8129 4010 18, ngày 31/12") == "Gọi •••, thư •••, STK •••, ngày 31/12"
