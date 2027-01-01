from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints.disputes import DISPUTE_STORE
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.dispute_service import VIETNAM, overdue_hours, working_deadline
from backend.tests.photos import id_photos
from backend.tests.test_write_errors import _Database

client = TestClient(app)
OWNER, STRANGER = "0900000621", "0900000622"
REPORT = "11111111-1111-4111-8111-111111111111"
STORED = "22222222-2222-4222-8222-222222222222"


def _bearer(phone, role="user"):
    return {"Authorization": f"Bearer {create_access_token({'sub': phone, 'phone': phone, 'role': role})}"}


ADMIN = _bearer("0900000001", "admin")


@pytest.fixture(autouse=True)
def stores():
    reports, disputes = list(REPORT_STORE), list(DISPUTE_STORE)
    DISPUTE_STORE.clear()
    REPORT_STORE.insert(
        0,
        {
            "report_id": REPORT,
            "entity_type": "phone_number",
            "entity_value": "0900000624",
            "incident_type": "PHISHING",
            "description": "Gọi điện giả danh",
            "status": "PENDING_VERIFICATION",
        },
    )
    yield
    REPORT_STORE[:], DISPUTE_STORE[:] = reports, disputes


def _submit(headers=None):
    res = client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": REPORT,
            "applicant_name": "Nguyễn Người Gửi",
            "applicant_phone": OWNER,
            "citizen_id": "000000000000",
            "reason": "Số này là của tôi, bị báo nhầm",
        },
        files=id_photos(),
        headers=headers or {},
    )
    assert res.status_code == 201
    return res.json()["data"]["dispute_id"]


def _vn(text):
    return datetime.fromisoformat(text).replace(tzinfo=VIETNAM)


@pytest.mark.parametrize(
    "sent,due",
    [
        ("2026-12-28T09:30:00", "2026-12-30T09:30:00"),
        ("2026-12-31T09:30:00", "2027-01-04T09:30:00"),
        ("2027-01-01T16:00:00", "2027-01-05T16:00:00"),
        ("2027-01-02T10:00:00", "2027-01-06T00:00:00"),
        ("2027-01-03T23:59:00", "2027-01-06T00:00:00"),
        ("2027-01-04T06:00:00", "2027-01-06T06:00:00"),
    ],
    ids=["monday", "thursday", "friday", "saturday", "sunday", "monday-still-sunday-in-utc"],
)
def test_the_deadline_skips_the_weekend_of_vietnam(sent, due):
    assert working_deadline(_vn(sent).astimezone(timezone.utc)) == _vn(due)


def test_the_sender_follows_the_request_to_its_conclusion():
    dispute_id = _submit(_bearer(OWNER))
    mine = client.get("/api/v1/disputes/mine", headers=_bearer(OWNER)).json()["data"]
    assert [(d["dispute_id"], d["status"], d["resolution_note"]) for d in mine] == [(dispute_id, "PROCESSING", None)]
    assert mine[0]["deadline_at"]

    client.post(
        f"/api/v1/admin/disputes/{dispute_id}/resolve",
        json={"decision": "REJECTED", "resolution_note": "Ảnh giấy tờ bị mờ"},
        headers=ADMIN,
    )
    one = client.get(f"/api/v1/disputes/{dispute_id}", headers=_bearer(OWNER))
    assert one.status_code == 200
    assert (one.json()["data"]["status"], one.json()["data"]["resolution_note"]) == ("REJECTED", "Ảnh giấy tờ bị mờ")
    assert one.headers["cache-control"] == "no-store"


def test_nobody_else_can_open_it():
    dispute_id = _submit(_bearer(OWNER))
    path = f"/api/v1/disputes/{dispute_id}"
    refused = client.get(path, headers=_bearer(STRANGER))
    assert refused.status_code == 403
    assert client.get(path).status_code == 401
    assert client.get("/api/v1/disputes/mine").status_code == 401
    assert client.get("/api/v1/disputes/mine", headers=_bearer(STRANGER)).json()["data"] == []
    for secret in (OWNER, "Nguyễn Người Gửi", "disputes/"):
        assert secret not in refused.text


def test_an_account_opened_later_with_the_same_phone_does_not_own_the_request():
    dispute_id = _submit()
    assert client.get(f"/api/v1/disputes/{dispute_id}", headers=_bearer(OWNER)).status_code == 403
    assert client.get("/api/v1/disputes/mine", headers=_bearer(OWNER)).json()["data"] == []


def _track(dispute_id, phone):
    return client.post("/api/v1/disputes/track", json={"dispute_id": dispute_id, "applicant_phone": phone})


def test_without_an_account_the_code_and_the_phone_show_the_result_only():
    dispute_id = _submit()
    res = _track(dispute_id, "+84 900 000 621")
    assert res.status_code == 200
    assert set(res.json()["data"]) == {
        "dispute_id", "status", "deadline_at", "created_at", "resolved_at", "resolution_note", "is_overdue",
    }
    assert "Nguyễn Người Gửi" not in res.text and OWNER not in res.text


def test_a_wrong_phone_and_a_wrong_code_look_the_same():
    wrong_phone, wrong_code = _track(_submit(), STRANGER), _track("dsp_khongco", OWNER)
    assert wrong_phone.status_code == wrong_code.status_code == 404
    assert wrong_phone.json() == wrong_code.json()


def test_late_requests_lead_the_admin_list_with_the_hours():
    now = datetime.now(timezone.utc)
    ids = [_submit() for _ in range(4)]
    due = {ids[0]: 5, ids[1]: -30, ids[2]: -3, ids[3]: -90}
    for dispute in DISPUTE_STORE:
        dispute["deadline_at"] = (now + timedelta(hours=due[dispute["dispute_id"]], seconds=-60)).isoformat()
    next(d for d in DISPUTE_STORE if d["dispute_id"] == ids[3])["status"] = "REJECTED"
    rows = client.get("/api/v1/disputes", headers=ADMIN).json()["data"]
    assert [(r["dispute_id"], r["is_overdue"], r["overdue_hours"]) for r in rows] == [
        (ids[1], True, 30), (ids[2], True, 3), (ids[0], False, None), (ids[3], False, None),
    ]
    assert client.get("/api/v1/disputes?limit=1", headers=ADMIN).json()["data"][0]["dispute_id"] == ids[1]


def test_a_settled_or_undated_request_is_never_late():
    now = datetime.now(timezone.utc)
    assert overdue_hours({"status": "ACCEPTED", "deadline_at": "2020-01-01T00:00:00+00:00"}, now) is None
    assert overdue_hours({"status": "PROCESSING", "deadline_at": None}, now) is None


@pytest.fixture
def database(monkeypatch):
    db = _Database()
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", db.connect)
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", db.connect)
    return db


def test_the_database_links_the_request_to_the_account(database):
    _submit(_bearer(OWNER))
    assert database.saved("INSERT INTO disputes")[0][-1] == OWNER


def test_the_owner_is_read_from_the_database(database):
    row = {"dispute_id": STORED, "report_id": REPORT, "applicant_name": "A", "applicant_phone": OWNER, "status": "PROCESSING"}
    database.rows = {"SELECT u.phone FROM disputes": [{"phone": OWNER}], "FROM disputes WHERE id": [row]}
    path = f"/api/v1/disputes/{STORED}"
    assert client.get(path, headers=_bearer(OWNER)).status_code == 200
    assert client.get(path, headers=_bearer(STRANGER)).status_code == 403
    database.rows["FROM disputes d JOIN users"] = [row]
    assert client.get("/api/v1/disputes/mine", headers=_bearer(OWNER)).json()["data"][0]["dispute_id"] == STORED


def test_a_database_that_is_down_is_said_so(database):
    database.down = True
    res = client.get("/api/v1/disputes/mine", headers=_bearer(OWNER))
    assert (res.status_code, res.json()["detail"]["code"]) == (503, "DATABASE_UNAVAILABLE")
