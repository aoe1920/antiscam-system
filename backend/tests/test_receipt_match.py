import json
import re
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import receipt_match_service
from backend.app.services.receipt_match_service import READINGS, compare
from backend.app.services.storage_service import SupabaseStorageAdapter
from backend.app.services.vision_service import VisionService
from backend.tests.photos import photo
from backend.tests.test_write_errors import _Database

client = TestClient(app)
REPORT = "33333333-3333-4333-8333-333333333333"
PATH = f"/api/v1/admin/reports/{REPORT}/receipt-check"
ACCOUNT = "190000000041"
IMAGE_URL = "https://storage.smartguard.vn/evidence/reports/bien-lai.jpg"
ADMIN = {"Authorization": f"Bearer {create_access_token({'sub': 'adm', 'phone': '0900000001', 'role': 'admin'})}"}


@pytest.fixture(autouse=True)
def report():
    reports, images = list(REPORT_STORE), dict(SupabaseStorageAdapter.LOCAL)
    READINGS.clear()
    row = {
        "report_id": REPORT,
        "entity_type": "bank_account",
        "entity_value": ACCOUNT,
        "incident_type": "DEPOSIT_SCAM",
        "description": "Lừa đặt cọc",
        "status": "PENDING_VERIFICATION",
        "sync_status": "PENDING",
        "evidence_url": IMAGE_URL,
    }
    REPORT_STORE.insert(0, row)
    SupabaseStorageAdapter.LOCAL[IMAGE_URL] = photo()
    yield row
    REPORT_STORE[:] = reports
    SupabaseStorageAdapter.LOCAL.clear()
    SupabaseStorageAdapter.LOCAL.update(images)
    READINGS.clear()


@pytest.fixture
def reader(monkeypatch):
    class _Reader:
        calls = 0
        answer = {"available": True, "ocr_text": "", "extracted_account": None, "inconsistencies": []}

        def __call__(self, image_bytes, mime_type="image/png"):
            self.calls += 1
            self.mime = mime_type
            return dict(self.answer)

        def says(self, account=None, text="", available=True):
            self.answer = {**self.answer, "available": available, "ocr_text": text, "extracted_account": account}

    fake = _Reader()
    monkeypatch.setattr(VisionService, "_analyze_receipt_with_gemini", fake)
    return fake


def _run(**params):
    res = client.post(PATH, headers=ADMIN, params=params)
    assert res.status_code == 200
    return res.json()["data"]


def _verdict(reported, seen):
    return compare({"entity_type": "bank_account", "entity_value": reported}, {"account": receipt_match_service._account(seen)})[
        "result"
    ]


def test_the_same_account_matches_and_both_numbers_are_shown(reader):
    reader.says(ACCOUNT)
    data = _run()
    assert (data["result"], data["reported_account"], data["receipt_account"]) == ("match", ACCOUNT, ACCOUNT)
    assert reader.mime == "image/jpeg"


def test_another_account_does_not_match_and_both_numbers_are_shown(reader):
    reader.says("190000000099")
    data = _run()
    assert (data["result"], data["reported_account"], data["receipt_account"]) == ("mismatch", ACCOUNT, "190000000099")


@pytest.mark.parametrize("seen", [None, "", "không rõ", "12", "Nguyễn Văn A"])
def test_an_unreadable_receipt_is_not_a_mismatch(reader, seen):
    reader.says(seen, text="Chuyển tiền thành công")
    data = _run()
    assert (data["result"], data["saved"]) == ("unreadable", True)


@pytest.mark.parametrize(
    "seen,result",
    [
        ("1900 0000 0041", "match"),
        ("1900.0000.0041", "match"),
        ("1900-0000-0042", "mismatch"),
        ("1900****0041", "match"),
        ("1900 xxxx 0041", "match"),
        ("1900••••0041", "match"),
        ("1900...0041", "match"),
        ("1900**0041", "match"),
        ("********0041", "match"),
        ("1900******", "match"),
        ("1900****0042", "mismatch"),
        ("1901****0041", "mismatch"),
        ("**********41", "unreadable"),
        ("************", "unreadable"),
    ],
)
def test_only_the_visible_part_is_compared(seen, result):
    assert _verdict(ACCOUNT, seen) == result


def test_accounts_with_letters_are_compared_whatever_the_case():
    assert _verdict("nht0001", "NHT 0001") == "match"
    assert _verdict("nhx0001", "NHX0002") == "mismatch"


def test_hidden_digits_are_marked_as_a_partial_match(reader):
    reader.says("1900****0041")
    assert _run()["partial"] is True


def test_the_reported_number_elsewhere_on_the_receipt_counts(reader):
    reader.says("190000000099", text="Từ 190000000099 đến 1900 0000 0041 số tiền 500.000 VND")
    assert _run()["result"] == "match"
    reader.says("190000000099", text="Mã 9190000000041 số tiền 500.000 VND")
    assert _run(again=True)["result"] == "mismatch"


def test_the_answer_is_kept_and_the_photo_is_read_once(reader):
    reader.says(ACCOUNT)
    assert client.get(PATH, headers=ADMIN).json()["data"]["checked"] is False
    first = _run()
    reader.says("190000000099")
    assert _run() == first
    assert client.get(PATH, headers=ADMIN).json()["data"]["result"] == "match"
    assert reader.calls == 1
    assert _run(again=True)["result"] == "mismatch"
    assert reader.calls == 2


def test_a_busy_reader_is_asked_again_next_time(reader):
    reader.says(available=False)
    data = _run()
    assert (data["result"], data["saved"]) == ("unreadable", False)
    reader.says(ACCOUNT)
    assert _run()["result"] == "match"


@pytest.mark.parametrize("seen", [ACCOUNT, "190000000099"])
def test_the_answer_never_decides_the_report(reader, report, seen):
    before = dict(report)
    reader.says(seen)
    _run()
    assert report == before


def test_a_report_about_a_phone_is_not_compared(reader, report):
    report.update(entity_type="phone_number", entity_value="0900000643")
    reader.says(ACCOUNT)
    data = _run()
    assert (data["result"], data["reported_account"], data["receipt_account"]) == ("not_applicable", None, ACCOUNT)


@pytest.mark.parametrize("url", [None, "https://example.com/a.png", "http://127.0.0.1/a.png", "file:///etc/hosts"])
def test_only_photos_of_our_own_store_are_opened(reader, report, monkeypatch, url):
    monkeypatch.setattr(receipt_match_service.urllib.request, "urlopen", lambda *a, **k: pytest.fail("opened"))
    report["evidence_url"] = url
    res = client.post(PATH, headers=ADMIN)
    assert (res.status_code, res.json()["detail"]["code"]) == (404, "RECEIPT_NOT_FOUND")
    assert reader.calls == 0


def test_only_admins_compare_receipts():
    user = {"Authorization": f"Bearer {create_access_token({'sub': 'u', 'phone': '0900000644', 'role': 'user'})}"}
    for method in (client.get, client.post):
        assert method(PATH).status_code == 401
        assert method(PATH, headers=user).status_code == 403


@pytest.fixture
def database(monkeypatch, report):
    db = _Database()
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", db.connect)
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", db.connect)
    db.rows = {
        "status, suspended_until::text AS suspended_until FROM users WHERE phone": [
            {"role": "admin", "status": "active", "suspended_until": None}
        ],
        "SELECT receipt_check": [{"receipt_check": None, "checked_at": None}],
    }
    return db


def test_the_database_keeps_the_reading_without_the_text(database, reader):
    reader.says(ACCOUNT, text="Nguyễn Văn A chuyển tiền")
    assert _run()["result"] == "match"
    kept = database.saved("UPDATE evidence_attachments")[0]
    assert json.loads(kept[0]) == {"account": ACCOUNT, "also_written": ""}
    database.rows["SELECT receipt_check"] = [{"receipt_check": json.loads(kept[0]), "checked_at": kept[1]}]
    assert _run()["result"] == "match"
    assert reader.calls == 1


def test_a_database_without_the_new_columns_says_so_before_reading(database, reader):
    database.broken, database.error = "receipt_check", psycopg.errors.UndefinedColumn
    for method in (client.get, client.post):
        res = method(PATH, headers=ADMIN)
        assert (res.status_code, res.json()["detail"]["code"]) == (503, "DATABASE_UPDATE_REQUIRED")
    assert reader.calls == 0


def test_the_sql_file_can_run_again_and_removes_nothing():
    sql = (Path(__file__).parents[1] / "init-db" / "04-disputes-admin.sql").read_text(encoding="utf-8")
    statements = [s.strip() for s in re.sub(r"--.*", "", sql).split(";") if s.strip()]
    assert statements and all("IF NOT EXISTS" in s for s in statements)
    assert not re.search(r"\b(?:DROP|DELETE|TRUNCATE|UPDATE)\b", " ".join(statements))
