from contextlib import contextmanager
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.main import app
from backend.app.services.graph_service import GraphService
from backend.tests.photos import id_photos, photo

client = TestClient(app)


def _png(color):
    buf = BytesIO()
    Image.new("RGB", (200, 200), color=color).save(buf, format="PNG")
    return buf.getvalue()


def _approved_report(entity_type, value, description="Lừa chuyển khoản đặt cọc", color=(40, 90, 160)):
    res = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": entity_type,
            "entity_value": value,
            "incident_type": "DEPOSIT_SCAM",
            "description": description,
        },
        files={"evidence_image": ("receipt.png", _png(color), "image/png")},
    )
    assert res.status_code == 201
    report_id = res.json()["data"]["report_id"]
    approved = client.post(f"/api/v1/admin/reports/{report_id}/moderate", json={"decision": "APPROVED"})
    assert approved.status_code == 200
    return report_id


def _dispute(report_id, phone="0900000301", headers=None, **files):
    res = client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": report_id,
            "applicant_name": "Người Khiếu Nại",
            "applicant_phone": phone,
            "citizen_id": "079200012345",
            "reason": "Đây là số của tôi, đề nghị gỡ cảnh báo",
        },
        files=id_photos(**files),
        headers=headers or {},
    )
    assert res.status_code == 201
    return res.json()["data"]


def _login(phone):
    account = {"phone": phone, "password": "Matkhau@123"}
    client.post("/api/v1/auth/register", json={"full_name": "Người Dùng", **account})
    token = client.post("/api/v1/auth/login", json=account).json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _level(entity_type, value):
    res = client.post("/api/v1/verify/entity", json={"entity_type": entity_type, "value": value})
    return res.json()["data"]["risk_level"]


def _accept(dispute_id):
    res = client.post(
        f"/api/v1/admin/disputes/{dispute_id}/resolve",
        json={"decision": "ACCEPTED", "resolution_note": "Đã đối chiếu giấy tờ"},
    )
    assert res.status_code == 200


def _waits_for_admin(dispute):
    return dispute["status"] == "PROCESSING" and dispute["auto_verification"]["auto_accepted"] is False


@pytest.mark.parametrize("spam_flagged", [False, True])
def test_a_bank_letter_does_not_clear_an_account_without_an_admin(spam_flagged):
    account = "190000000011" if spam_flagged else "190000000012"
    report_id = _approved_report("bank_account", account)
    next(r for r in REPORT_STORE if r["report_id"] == report_id)["spam_flagged"] = spam_flagged

    dispute = _dispute(
        report_id,
        headers=_login("0900000301"),
        bank_confirmation=("xac-nhan.jpg", photo(), "image/jpeg"),
    )

    assert _waits_for_admin(dispute)
    assert dispute["auto_verification"]["verification_tier"] == "STANDARD_MANUAL_REVIEW"
    assert _level("bank_account", account) == "CRITICAL"


@pytest.mark.parametrize("spam_flagged", [False, True])
def test_signing_up_with_a_reported_phone_does_not_clear_it(spam_flagged):
    phone = "0900000311" if spam_flagged else "0900000312"
    report_id = _approved_report("phone_number", phone)
    next(r for r in REPORT_STORE if r["report_id"] == report_id)["spam_flagged"] = spam_flagged

    dispute = _dispute(report_id, phone=phone, headers=_login(phone))

    assert _waits_for_admin(dispute)
    assert _level("phone_number", phone) == "CRITICAL"


@pytest.mark.parametrize(
    "entity_type,value",
    [("social_profile", "https://facebook.com/lua.dao.test"), ("domain", "https://trang-gia-test.xyz/nap-tien")],
)
def test_profiles_and_unofficial_sites_wait_for_an_admin(entity_type, value):
    report_id = _approved_report(entity_type, value)
    next(r for r in REPORT_STORE if r["report_id"] == report_id)["spam_flagged"] = True

    dispute = _dispute(
        report_id,
        headers=_login("0900000301"),
        bank_confirmation=("xac-nhan.jpg", photo(), "image/jpeg"),
    )

    assert _waits_for_admin(dispute)


@pytest.mark.parametrize("entity_type,value", [("bank_account", "190000000021"), ("phone_number", "0900000321")])
def test_a_number_stays_red_until_its_last_approved_report_is_cleared(entity_type, value):
    first = _approved_report(entity_type, value, "Báo cáo thứ nhất", (200, 40, 40))
    second = _approved_report(entity_type, value, "Báo cáo thứ hai", (40, 200, 40))

    _accept(_dispute(second)["dispute_id"])
    assert _level(entity_type, value) == "CRITICAL"
    assert GraphService.OFFLINE_REGISTRY[value]["reason"] == "Báo cáo thứ nhất"

    _accept(_dispute(first)["dispute_id"])
    assert _level(entity_type, value) == "SAFE"


R1 = "11111111-1111-4111-8111-111111111111"
R2 = "22222222-2222-4222-8222-222222222222"


class _FakeDatabase:

    def __init__(self, entity_type, first_value, second_value):
        self.reports = {R1: [entity_type, first_value, "APPROVED"], R2: [entity_type, second_value, "APPROVED"]}
        self.cleared = []
        self.in_transaction = False
        self.rows = []

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def cursor(self):
        return self

    @contextmanager
    def transaction(self):
        self.in_transaction = True
        yield
        self.in_transaction = False

    def execute(self, sql, params=()):
        text = " ".join(sql.split())
        self.rows = []
        if text.startswith("UPDATE disputes"):
            self.rows = [(params[-1],)]
        elif text.startswith("UPDATE scam_reports"):
            report = self.reports[params[0]]
            report[2] = "DISPUTED"
            self.rows = [(report[0], report[1])]
        elif "FROM scam_reports" in text:
            assert self.in_transaction
            assert "status = 'APPROVED'" in text
            entity_type = params[0]
            self.rows = [
                (value,) for etype, value, status in self.reports.values()
                if etype == entity_type and status == "APPROVED" and ("strpos" in text or value == params[1])
            ]
        elif text.startswith("SELECT id::text FROM banks"):
            self.rows = [("bank",)]
        elif "is_blacklisted = FALSE" in text or "is_active = FALSE" in text:
            self.cleared.append(params[0])

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return self.rows


@pytest.mark.parametrize(
    "entity_type,first_value,second_value,stored",
    [
        ("phone_number", "0900000331", "0900000331", "0900000331"),
        ("bank_account", "190000000031", "190000000031", "190000000031"),
        ("domain", "https://www.trang-gia.xyz/a", "trang-gia.xyz", "trang-gia.xyz"),
    ],
)
def test_the_database_label_goes_with_the_last_approved_report(monkeypatch, entity_type, first_value, second_value, stored):
    database = _FakeDatabase(entity_type, first_value, second_value)
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", lambda *_, **__: database)

    SupabasePgStore.resolve_dispute(R1, "ACCEPTED", "SYNCED", "ok")
    assert database.cleared == []

    SupabasePgStore.resolve_dispute(R2, "ACCEPTED", "SYNCED", "ok")
    assert database.cleared == [stored]


def test_a_longer_domain_does_not_keep_another_one_red(monkeypatch):
    database = _FakeDatabase("domain", "gia.xyz", "trang-gia.xyz")
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", lambda *_, **__: database)

    SupabasePgStore.resolve_dispute(R1, "ACCEPTED", "SYNCED", "ok")
    assert database.cleared == ["gia.xyz"]
