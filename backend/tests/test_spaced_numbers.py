import time
import unicodedata

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.schemas.verification import RiskLevel, VerifyPostRequest
from backend.app.services.graph_service import GraphService
from backend.app.services.nlp_service import NLPService
from backend.app.services.verification_service import VerificationService

client = TestClient(app)
service = VerificationService()

REPORTED_ACCOUNT = "9876543210"
REPORTED_PHONE = "0944000001"
NO_BREAK_SPACE, NARROW_NO_BREAK_SPACE = chr(0xA0), chr(0x202F)


@pytest.fixture(autouse=True)
def reported_phone():
    GraphService.register_offline(REPORTED_PHONE, 1, "Báo cáo lừa đảo kiểm thử k=1")
    yield
    GraphService.unregister_offline(REPORTED_PHONE)


def _check(text: str):
    return service.verify_post(VerifyPostRequest(content=text))


def _accounts(text: str) -> list:
    return NLPService.extract_vietnamese_entities(text)["bank_accounts"]


SPACED_MESSAGES = [
    "Chuyen vao STK 9876 5432 10 MBBank",
    "STK: 98765 43210",
    "9876 543 210",
    "STK:\n9876 5432 10",
    "Số tài khoản\n9876 543 210\nNGUYEN VAN A",
    "STK9876 5432 10",
    "Chuyển vào 9876 5432 10, MBBank, 500.000đ",
]


@pytest.mark.parametrize("text", SPACED_MESSAGES)
@pytest.mark.parametrize("separator", [" ", NO_BREAK_SPACE, NARROW_NO_BREAK_SPACE, ".", "-"])
def test_reported_account_is_critical_however_its_digits_are_grouped(text, separator):
    for spaced in ("9876 5432 10", "98765 43210", "9876 543 210"):
        text = text.replace(spaced, spaced.replace(" ", separator))
    result = _check(text)
    assert result.extracted_entities["bank_accounts"] == [REPORTED_ACCOUNT]
    assert (result.risk_level, result.trigger_sos) == (RiskLevel.CRITICAL, True)


@pytest.mark.parametrize(
    "text",
    ["STK 9876543210 MBBank", "9876543210", "Gửi 9876543210 nhé", "STK:\n9876543210"],
)
def test_reported_account_without_spaces_is_still_critical(text):
    result = _check(text)
    assert result.extracted_entities["bank_accounts"] == [REPORTED_ACCOUNT]
    assert (result.risk_level, result.trigger_sos) == (RiskLevel.CRITICAL, True)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("STK 1903 4567 8901 23 Techcombank", ["19034567890123"]),
        ("STK: 101 234 567 890", ["101234567890"]),
        ("STK 1234 5678 ACB", ["12345678"]),
        ("STK 987654 3210", ["9876543210"]),
        ("STK 9876 5432 10 0944 000 001", ["9876543210"]),
        ("Đơn hàng 1234 5678 90, chuyển khoản STK 9876 5432 10", ["9876543210"]),
        ("STK 1900 1234 56 ACB", ["1900123456"]),
        ("STK 0381 000 123 456 Vietcombank", ["0381000123456"]),
        ("Má ơi gửi vô 9876 5432 10 nha", ["9876543210"]),
    ],
)
def test_grouped_account_is_read_whole(text, expected):
    assert _accounts(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        "Mã đơn hàng 1234 5678 90",
        "Mã đơn 1234 5678 90 đã xuất kho",
        "Mã khách hàng 1234 5678 90",
        "Mã vận đơn: 9876-5432-10",
        "Số tiền 10 000 000 đ",
        "Số tiền 100 000 000 đ",
        "Chuyển 5.000.000 VND",
        "Chuyển khoản 150.000.000 VND",
        "Số dư TK: 152 345 678 VND",
        "CCCD 0792 0001 2345",
        "Mã OTP 123 456",
        "Mã xác thực 8899 1122",
        "Vietcombank: 8899 1122 là mã OTP của bạn",
        "Hotline 1900 545 413",
        "Hotline Vietcombank 1900 545 413",
        "Tổng đài 1900.545.413",
        "Gọi 1800 1234 để được hỗ trợ",
        "Đóng học phí năm học 2025-2026 qua chuyển khoản",
        "Chuyển khoản học phí 2025-2026",
        "Chuyển khoản ngày 22-12-2026 lúc 10.30",
        "Máy chủ 192.168.100.12",
        "SĐT 0944 000 002",
        "Chuyển khoản MoMo 0944.000.002",
        "STK MoMo 0944 000 002",
        "0944 000 002 0944 000 003",
        "Gọi +84 944 000 002 hoặc 0084 944 000 002",
    ],
)
def test_other_spaced_numbers_are_not_accounts(text):
    assert _accounts(text) == []
    assert _accounts(unicodedata.normalize("NFD", text)) == []


def test_spaced_phone_is_listed_only_as_a_phone():
    found = NLPService.extract_vietnamese_entities("Chuyển khoản 0944 000 002 hoặc 0944-000-003")
    assert (found["phone_numbers"], found["bank_accounts"]) == (["0944000002", "0944000003"], [])


@pytest.mark.parametrize("text", ["Tổng đài 1900545413", "Tổng đài 1900 545 413", "Hotline: 1900.545.413"])
def test_official_hotline_in_a_message_is_safe(text):
    result = _check(text)
    assert (result.risk_level, result.trigger_sos) == (RiskLevel.SAFE, False)


def _verify_entity(entity_type: str, value: str, **extra) -> dict:
    response = client.post("/api/v1/verify/entity", json={"entity_type": entity_type, "value": value, **extra})
    assert response.status_code == 200
    return response.json()["data"]


@pytest.mark.parametrize(
    ("entity_type", "plain", "written"),
    [
        ("phone_number", REPORTED_PHONE, "+84944000001"),
        ("phone_number", REPORTED_PHONE, "0944 000 001"),
        ("phone_number", REPORTED_PHONE, "84944000001"),
        ("phone_number", REPORTED_PHONE, "+84 (0) 944.000.001"),
        ("phone_number", REPORTED_PHONE, "0084 944 000 001"),
        ("bank_account", REPORTED_ACCOUNT, "9876 5432 10"),
        ("bank_account", REPORTED_ACCOUNT, "9876.5432.10"),
        ("bank_account", REPORTED_ACCOUNT, "9876-5432-10"),
        ("bank_account", REPORTED_ACCOUNT, f"9876{NO_BREAK_SPACE}5432{NO_BREAK_SPACE}10"),
    ],
)
def test_entity_check_gives_the_same_result_for_every_way_to_write_a_number(entity_type, plain, written):
    expected = _verify_entity(entity_type, plain)
    assert (expected["risk_level"], expected["trigger_sos"]) == ("CRITICAL", True)
    assert _verify_entity(entity_type, written) == expected
    with_text = _verify_entity(entity_type, written, content_text="Mai gặp nhé")
    assert (with_text["risk_level"], with_text["trigger_sos"]) == ("CRITICAL", True)


def test_entity_check_keeps_official_hotlines_and_non_numbers_as_they_are():
    for hotline in ("1900545413", "1900 545 413", "113"):
        result = _verify_entity("phone_number", hotline)
        assert (result["risk_level"], result["is_whitelisted"]) == ("SAFE", True)
    for entity_type, value in (("domain", "abc-xyz.example.com"), ("social_profile", "facebook.com/an.nguyen-01")):
        GraphService.register_offline(value, 1, "Báo cáo lừa đảo kiểm thử k=1")
        try:
            result = _verify_entity(entity_type, value)
        finally:
            GraphService.unregister_offline(value)
        assert (result["entity_value"], result["risk_level"]) == (value, "CRITICAL")


def test_very_long_runs_of_numbers_are_scanned_quickly():
    for piece in ("1 ", "123 ", "1234 ", "1234.", "1234 5678 90, ", "9876 543 210 / ", "0944 000 001 1234567 ", "ma 1234 5678 9, "):
        text = (piece * (100_000 // len(piece) + 1))[:100_000]
        started = time.perf_counter()
        NLPService.extract_vietnamese_entities(text)
        assert time.perf_counter() - started < 5
