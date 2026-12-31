import hashlib
import json
import time
from io import BytesIO
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.main import app
from backend.app.schemas.verification import EntityType
from backend.app.services.offline_list_service import OfflineListService
from backend.app.services.repositories import OutboxSyncService

client = TestClient(app)

URL = "/api/v1/verify/offline-list"
PHONE, ACCOUNT = "0900000711", "970400000711"


def _hash(kind: str, number: str) -> str:
    return hashlib.sha256(f"smartguard-offline-v1:{kind}:{number}".encode()).hexdigest()


def _report(entity_type: str, value: str) -> dict:
    return {"report_id": f"rep-{value}", "entity_type": entity_type, "entity_value": value}


def _approve(entity_type: str, value: str):
    OutboxSyncService.OUTBOX_QUEUE[f"rep-{value}"] = {"type": "REPORT_APPROVAL", "payload": _report(entity_type, value)}


@pytest.fixture(autouse=True)
def reports(monkeypatch):
    monkeypatch.setattr(OutboxSyncService, "OUTBOX_QUEUE", {})
    monkeypatch.setattr(OfflineListService, "_cached", None)


class _Database:
    def __init__(self, rows):
        self.rows = rows
        self.asked = 0

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def cursor(self):
        return self

    def execute(self, sql, params):
        self.asked += 1
        assert sql.count("is_blacklisted") == 2
        self.limit = params[0]

    def fetchall(self):
        return self.rows[: self.limit]


@pytest.fixture
def database(monkeypatch):
    stored = _Database([])
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(PgConnectionPool, "connection", classmethod(lambda cls, dsn, **_: stored))
    return stored


def _data(res) -> dict:
    assert res.status_code == 200, res.text
    return res.json()["data"]


def test_list_holds_only_hashes_of_approved_numbers():
    _approve("phone_number", PHONE)
    _approve("bank_account", ACCOUNT)
    _approve("domain", "abc-xyz.shop")
    res = client.get(URL)
    data = _data(res)
    assert (data["phones"], data["accounts"]) == ([_hash("phone", PHONE)], [_hash("account", ACCOUNT)])
    assert (data["total"], data["truncated"], data["algorithm"]) == (2, False, "SHA-256")
    assert data["prefix"] == "smartguard-offline-v1"
    assert PHONE not in res.text and ACCOUNT not in res.text


@pytest.mark.parametrize("written", ["0900 000 711", "+84 900 000 711", "0084900000711", "84900000711", "(0900).000-711"])
def test_every_way_of_writing_a_phone_number_gives_one_hash(written):
    assert OfflineListService.hash_number(EntityType.PHONE, written) == _hash("phone", PHONE)


def test_every_way_of_writing_an_account_gives_one_hash():
    for written in ("9704 0000 0711", "9704.0000.0711", "9704-0000-0711"):
        assert OfflineListService.hash_number(EntityType.BANK_ACCOUNT, written) == _hash("account", ACCOUNT)
    assert OfflineListService.hash_number(EntityType.BANK_ACCOUNT, "abc12345") == _hash("account", "ABC12345")


def test_contract_example_matches_the_server():
    contract = (Path(__file__).parents[2] / "docs" / "API_CONTRACT.md").read_text(encoding="utf-8")
    assert OfflineListService.hash_number(EntityType.PHONE, "0900000123") in contract
    assert OfflineListService.hash_number(EntityType.BANK_ACCOUNT, "970400000123") in contract


def test_unchanged_list_is_not_sent_again():
    _approve("phone_number", PHONE)
    first = client.get(URL)
    etag = first.headers["etag"]
    assert etag == f'"{_data(first)["version"]}"'
    for asked in (etag, f"W/{etag}", f'"khac", {etag}'):
        again = client.get(URL, headers={"If-None-Match": asked})
        assert (again.status_code, again.content, again.headers["etag"]) == (304, b"", etag)
    _approve("bank_account", ACCOUNT)
    changed = client.get(URL, headers={"If-None-Match": etag})
    assert changed.status_code == 200
    assert changed.headers["etag"] != etag


def test_cleared_number_leaves_the_list():
    image = BytesIO()
    Image.new("RGB", (120, 120), color=(15, 80, 45)).save(image, format="PNG")
    sent = client.post(
        "/api/v1/reports/submit",
        data={"entity_type": "phone_number", "entity_value": PHONE, "incident_type": "DEPOSIT_SCAM", "description": "Lừa chuyển cọc phòng trọ"},
        files={"evidence_image": ("a.png", image.getvalue(), "image/png")},
    )
    report_id = sent.json()["data"]["report_id"]
    assert _data(client.get(URL))["phones"] == []
    client.post(f"/api/v1/admin/reports/{report_id}/moderate", json={"decision": "APPROVED"})
    listed = client.get(URL)
    assert _data(listed)["phones"] == [_hash("phone", PHONE)]
    from backend.tests.photos import id_photos
    dispute = client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": report_id,
            "applicant_name": "Người Khiếu Nại",
            "applicant_phone": "0900000301",
            "citizen_id": "079200012345",
            "reason": "Đây là số của tôi, đề nghị gỡ cảnh báo",
        },
        files=id_photos(),
    )
    dispute_id = dispute.json()["data"]["dispute_id"]
    assert client.post(f"/api/v1/admin/disputes/{dispute_id}/resolve", json={"decision": "ACCEPTED"}).status_code == 200
    updated = client.get(URL, headers={"If-None-Match": listed.headers["etag"]})
    assert _data(updated)["phones"] == []


def test_list_stays_small_and_quick_when_full(database):
    database.rows = [("phone_number", f"09{n:08d}") for n in range(3000)] + [("bank_account", f"{n:014d}") for n in range(3000)]
    res = client.get(URL)
    data = _data(res)
    assert (data["total"], len(data["phones"]), data["truncated"]) == (5000, 3000, True)
    assert len(res.content) < 1_000_000
    known = set(json.loads(res.content)["data"]["phones"])
    started = time.perf_counter()
    assert OfflineListService.hash_number(EntityType.PHONE, "0900000005") in known
    assert time.perf_counter() - started < 0.05


def test_list_is_read_from_the_database_once_in_a_while(database, monkeypatch):
    database.rows = [("phone_number", PHONE)]
    for _ in range(3):
        assert _data(client.get(URL))["total"] == 1
    assert database.asked == 1
    database.rows = []
    monkeypatch.setattr(OfflineListService, "CACHE_SEC", 0.0)
    monkeypatch.setattr(OfflineListService, "_cached", None)
    assert _data(client.get(URL))["total"] == 0


def test_lost_database_never_looks_like_an_empty_list(database, monkeypatch):
    def _down(cls, dsn, **_):
        raise psycopg.OperationalError("connection refused")

    monkeypatch.setattr(PgConnectionPool, "connection", classmethod(_down))
    res = client.get(URL)
    assert (res.status_code, res.json()["detail"]["code"]) == (503, "DATABASE_UNAVAILABLE")
