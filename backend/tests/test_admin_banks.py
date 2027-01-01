import time

import pytest
from fastapi.testclient import TestClient

from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import HotLookupCache
from backend.app.main import app
from backend.app.services.bank_account_service import check_pattern
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import AuditRepository, BankRepository
from backend.tests.test_write_errors import _Database

client = TestClient(app)
LOGO = "https://logo.test/ngan-hang-thu.png"
BANK = {
    "bin": "970499",
    "code": "NHT",
    "short_name": "NganHangThu",
    "name": "Ngân hàng chạy thử",
    "account_no_regex": "^[0-9]{5}$",
}


@pytest.fixture(autouse=True)
def stores():
    banks, logs, registry = dict(BankRepository.BANKS), list(AuditRepository.LOGS), dict(GraphService.OFFLINE_REGISTRY)
    HotLookupCache.clear()
    yield
    for store, before in ((BankRepository.BANKS, banks), (GraphService.OFFLINE_REGISTRY, registry)):
        store.clear()
        store.update(before)
    AuditRepository.LOGS[:] = logs
    HotLookupCache.clear()


def _save(**changes):
    return client.post("/api/v1/admin/banks", json={**BANK, **changes})


def _check(text):
    res = client.post("/api/v1/verify/post", json={"content": text})
    assert res.status_code == 200
    return res.json()["data"]


def _stored():
    rows = client.get("/api/v1/admin/banks").json()["data"]
    return next(b for b in rows if b["bin"] == BANK["bin"])


def test_a_logo_is_added_kept_changed_and_cleared():
    assert _save(logo_url=LOGO).json()["data"]["logo_url"] == LOGO
    assert _save(name="Tên mới").json()["data"]["logo_url"] == LOGO
    assert (_stored()["name"], _stored()["logo_url"]) == ("Tên mới", LOGO)
    assert _save(logo_url="").json()["data"]["logo_url"] is None
    assert _stored()["logo_url"] is None


@pytest.mark.parametrize(
    "address",
    ["http://logo.test/a.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "https://logo.test/a b.png",
     "https://logo", "https://a:b@logo.test/a.png", 'https://logo.test/"onerror="x', "https://[logo.test"],
)
def test_an_unsafe_logo_address_is_refused(address):
    res = _save(logo_url=address)
    assert (res.status_code, res.json()["detail"]["code"]) == (400, "INVALID_BANK_CONFIG")
    assert BANK["bin"] not in BankRepository.BANKS


def test_logo_and_pattern_are_written_to_the_database(monkeypatch):
    db = _Database()
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", db.connect)
    assert _save(logo_url=LOGO).status_code == 200
    assert _save().status_code == 200
    first, second = db.saved("INSERT INTO banks")
    assert (first[4], first[-1]) == ("^[0-9]{5}$", LOGO)
    assert second[-1] is None
    assert "COALESCE(EXCLUDED.logo_url, banks.logo_url)" in next(sql for sql, _ in db.writes if "INTO banks" in sql)


@pytest.mark.parametrize(
    "pattern",
    [r"^[0-9]{6,19}$", r"^\d{10}$", r"^\d+$", r"^(?:[0-9]{10}|[0-9]{13})$", r"^VC[0-9A-Z]{6,10}$", r"^19\d{12}$", r"^\d{8}\d?$"],
)
def test_ordinary_patterns_are_accepted(pattern):
    assert check_pattern(pattern) == pattern
    assert _save(account_no_regex=pattern).status_code == 200


@pytest.mark.parametrize(
    "pattern",
    [
        "", "[0-9]{10}", "^[0-9]{10}", "^[0-9{10}$", "^[9-0]{10}$", "^[0-9]{12,8}$", "^(\\d+)+$", "^([0-9]*)*$",
        "^(?:a|a)*$", "^(?=.*a)\\d{8}$", "^.*$", "^\\w{8}$", "^(\\d{8})\\1$", "^\\d*\\d*\\d*\\d*$",
        "^\\d{3}$", "^\\d{26}$", "^[^0-9]{8}$", "^\\d{8}$\n^\\d{9}$", "^" + "[0-9]" * 30 + "$",
    ],
)
def test_a_broken_or_slow_pattern_is_refused_at_once(pattern):
    started = time.perf_counter()
    res = _save(account_no_regex=pattern)
    assert (res.status_code, res.json()["detail"]["code"]) == (400, "INVALID_BANK_CONFIG")
    assert time.perf_counter() - started < 1
    assert BANK["bin"] not in BankRepository.BANKS


def test_the_new_pattern_is_used_from_the_next_message_on():
    text = "Chuyển khoản vào NganHangThu số 48213 giúp mình"
    _save(logo_url=LOGO)
    data = _check(text)
    assert data["extracted_entities"]["bank_accounts"] == ["48213"]
    assert data["recognized_banks"] == [{"account": "48213", "bank_name": "NganHangThu", "logo_url": LOGO}]

    _save(account_no_regex="^NHT[0-9]{4}$")
    assert _check(text)["extracted_entities"]["bank_accounts"] == []
    data = _check("STK nht4821 ngân hàng NganHangThu")
    assert data["extracted_entities"]["bank_accounts"] == ["nht4821"]


def test_an_ordinary_account_is_named_after_the_bank_next_to_it():
    data = _check("Gửi vào Vietcombank 0011 0022 0033 hoặc Techcombank 19000000000011")
    assert {b["account"]: b["bank_name"] for b in data["recognized_banks"]} == {
        "001100220033": "Vietcombank",
        "19000000000011": "Techcombank",
    }


@pytest.mark.parametrize(
    "text",
    [
        "NganHangThu hẹn bạn lúc 48213",
        "Tài khoản NganHangThu bị trừ 48213 VND",
        "Tài khoản NganHangThu: mã 48213 là OTP",
        "Chuyển khoản cho shop, NganHangThu, đơn hàng 48213",
        "Chuyển khoản qua nganhangthu48213.com",
    ],
)
def test_other_numbers_near_a_bank_name_are_not_accounts(text):
    _save()
    assert _check(text)["extracted_entities"]["bank_accounts"] == []


def test_a_stopped_bank_is_not_used_but_a_reported_account_stays_red():
    text = "Chuyển khoản vào NganHangThu số 48213 giúp mình"
    _save()
    assert _check(text)["recognized_banks"]
    _save(is_active=False)
    data = _check(text)
    assert (data["extracted_entities"]["bank_accounts"], data["recognized_banks"]) == ([], [])

    GraphService.register_offline("480000000213", 1, "Đã bị tố cáo")
    data = _check("Chuyển khoản vào NganHangThu số 480000000213 giúp mình")
    assert data["risk_level"] == "CRITICAL" and data["recognized_banks"] == []
    entity = client.post("/api/v1/verify/entity", json={"entity_type": "bank_account", "value": "480000000213"})
    assert entity.json()["data"]["risk_level"] == "CRITICAL"


def test_a_pattern_saved_before_the_check_existed_is_ignored():
    BankRepository.BANKS[BANK["bin"]] = {**BANK, "account_no_regex": "^(\\d+)+$", "is_active": True}
    started = time.perf_counter()
    assert _check("Chuyển khoản vào NganHangThu số 48213 giúp mình")["recognized_banks"] == []
    assert time.perf_counter() - started < 2


def test_a_scanned_code_shows_the_logo_of_an_active_bank():
    from backend.app.services.vision_service import VisionService

    account = "38540010A00000072701240006970499011048213000990208QRIBFTTA"
    body = f"000201010212{account}53037045802VN6304"
    payload = body + VisionService.compute_crc16(body)
    assert client.post("/api/v1/verify/vietqr", json={"qr_payload": payload}).json()["data"]["bank_logo_url"] is None
    _save(logo_url=LOGO)
    assert client.post("/api/v1/verify/vietqr", json={"qr_payload": payload}).json()["data"]["bank_logo_url"] == LOGO
    _save(is_active=False)
    assert client.post("/api/v1/verify/vietqr", json={"qr_payload": payload}).json()["data"]["bank_logo_url"] is None
