from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.repositories import LookupRepository

client = TestClient(app)

URL = "/api/v1/verify/history"
ME = "0933200100"
OTHER = "0933200200"
MY_ID = "usr-hist-me"


def _bearer(phone: str = ME, sub: str = MY_ID, role: str = "user", expires: int = 600) -> dict:
    token = create_access_token({"sub": sub, "phone": phone, "role": role}, expires_delta=expires)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def _history(monkeypatch):
    monkeypatch.setattr(LookupRepository, "HISTORY", [])
    for owner, value in ((ME, "0987000001"), (OTHER, "0987000002"), (None, "0987000003"), (MY_ID, "0987000004")):
        LookupRepository.save("phone_number", value, 90.0, "SAFE", {}, channel="WEB", user_id=owner)


def _values(res) -> list:
    assert res.status_code == 200, res.text
    return [item["entity_value"] for item in res.json()["data"]]


def _error(res) -> tuple:
    return res.status_code, res.json()["detail"]["code"]


@pytest.mark.parametrize("params", [{}, {"user_id": ""}, {"user_id": "   "}, {"limit": 100}])
def test_history_needs_an_owner(params):
    assert _error(client.get(URL, params=params)) == (401, "HISTORY_AUTH_REQUIRED")


def test_signed_in_user_only_sees_own_history():
    assert _values(client.get(URL, headers=_bearer())) == ["0987000001"]
    assert _values(client.get(URL, params={"user_id": ME}, headers=_bearer())) == ["0987000001"]
    assert _values(client.get(URL, params={"user_id": "+84 933 200 100"}, headers=_bearer())) == ["0987000001"]
    assert _values(client.get(URL, params={"user_id": MY_ID}, headers=_bearer())) == ["0987000004"]


@pytest.mark.parametrize("role", ["user", "admin"])
def test_signed_in_user_cannot_read_another_account(role):
    res = client.get(URL, params={"user_id": OTHER}, headers=_bearer(role=role))
    assert _error(res) == (403, "HISTORY_IDENTITY_MISMATCH")
    assert "data" not in res.json()


def test_bad_tokens_are_rejected_even_with_matching_phone():
    good = _bearer()["Authorization"]
    bad = [
        "abc",
        "Bearer ",
        "Bearer abc.def.ghi",
        good.replace("Bearer ", "Basic "),
        good.replace("Bearer ", "Digest "),
        good[:-3] + "AAA",
        _bearer(expires=-5)["Authorization"],
        f"Bearer {create_access_token({'role': 'user'})}",
    ]
    for value in bad:
        res = client.get(URL, params={"user_id": ME}, headers={"Authorization": value})
        assert _error(res) == (401, "TOKEN_EXPIRED_OR_INVALID"), value


def test_released_app_without_token_keeps_working_until_flag_is_on(monkeypatch):
    assert _values(client.get(URL, params={"user_id": ME})) == ["0987000001"]
    monkeypatch.setattr(settings, "HISTORY_REQUIRE_AUTH", True)
    assert _error(client.get(URL, params={"user_id": ME})) == (401, "HISTORY_AUTH_REQUIRED")
    assert _values(client.get(URL, params={"user_id": ME}, headers=_bearer())) == ["0987000001"]


def test_storage_layer_refuses_queries_without_owner(monkeypatch):
    asked = []

    def _fetch(cls, user_id, limit=20):
        asked.append(user_id)
        return []

    monkeypatch.setattr(SupabasePgStore, "list_lookup_history", classmethod(_fetch))
    assert LookupRepository.list_history("") == []
    assert LookupRepository.list_history("  ") == []
    assert asked == []
    assert [i["entity_value"] for i in LookupRepository.list_history(ME)] == ["0987000001"]
    assert asked == [ME]


WRITE_ENDPOINTS = ("entity", "vietqr", "url", "post", "receipt", "audio")
ANONYMOUS_WRITE_ENDPOINTS = {"entity", "post", "receipt", "audio"}
QR_PREFIX = "00020101021138570010A00000072701270006970422011300000000000010208QRIBFTTA53037045802VN6304"


def _qr_payload() -> str:
    crc = 0xFFFF
    for byte in QR_PREFIX.encode():
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return f"{QR_PREFIX}{crc:04X}"


def _png_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (64, 64), color=(248, 250, 252)).save(buf, format="PNG")
    return buf.getvalue()


def _verify_call(endpoint: str, user_id=..., headers=None):
    hdrs = headers or {}
    if endpoint == "entity":
        body = {"entity_type": "phone_number", "value": "0933100255", "channel": "WEB"}
        if user_id is not ...:
            body["user_id"] = user_id
        res = client.post("/api/v1/verify/entity", json=body, headers=hdrs)
        expected_key = "credit_score"
    elif endpoint == "vietqr":
        body = {"qr_payload": _qr_payload(), "channel": "WEB"}
        if user_id is not ...:
            body["user_id"] = user_id
        res = client.post("/api/v1/verify/vietqr", json=body, headers=hdrs)
        expected_key = "account_verification"
    elif endpoint == "url":
        body = {"url": "https://vietcombank.com.vn", "channel": "WEB"}
        if user_id is not ...:
            body["user_id"] = user_id
        res = client.post("/api/v1/verify/url", json=body, headers=hdrs)
        expected_key = "normalized_url"
    elif endpoint == "post":
        params = {} if user_id is ... or user_id is None else {"user_id": user_id}
        res = client.post("/api/v1/verify/post", params=params, json={"content": "Chuyển cọc ngay tới 0933100255"}, headers=hdrs)
        expected_key = "credit_score"
    elif endpoint == "receipt":
        params = {} if user_id is ... or user_id is None else {"user_id": user_id}
        res = client.post(
            "/api/v1/verify/receipt",
            params=params,
            files={"image": ("receipt.png", _png_bytes(), "image/png")},
            headers=hdrs,
        )
        expected_key = "verdict"
    elif endpoint == "audio":
        params = {} if user_id is ... or user_id is None else {"user_id": user_id}
        res = client.post(
            "/api/v1/verify/audio",
            params=params,
            data={"transcript_text": "Xin chào, gọi xác nhận giao dịch"},
            headers=hdrs,
        )
        expected_key = "verification"
    else:
        raise ValueError(endpoint)
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["success"] is True
    assert expected_key in payload["data"]
    return payload["data"]


def _assert_no_attributed_write(endpoint: str):
    if endpoint in ANONYMOUS_WRITE_ENDPOINTS:
        assert len(LookupRepository.HISTORY) == 1
        assert LookupRepository.HISTORY[0]["user_id"] is None
    else:
        assert LookupRepository.HISTORY == []


@pytest.mark.parametrize("endpoint", WRITE_ENDPOINTS)
@pytest.mark.parametrize("role", ["user", "admin"])
def test_signed_in_user_cannot_write_to_another_account(endpoint, role):
    LookupRepository.HISTORY.clear()
    _verify_call(endpoint, user_id=OTHER, headers=_bearer(role=role))
    _assert_no_attributed_write(endpoint)
    assert _values(client.get(URL, headers=_bearer(phone=OTHER, sub="usr-hist-other"))) == []
    assert _values(client.get(URL, headers=_bearer())) == []


@pytest.mark.parametrize("endpoint", WRITE_ENDPOINTS)
def test_bad_tokens_do_not_write_history_and_keep_check_working(endpoint):
    good = _bearer()["Authorization"]
    bad = [
        "",
        "abc",
        "Bearer ",
        "Bearer abc.def.ghi",
        good.replace("Bearer ", "Basic "),
        good.replace("Bearer ", "Digest "),
        good[:-3] + "AAA",
        _bearer(expires=-5)["Authorization"],
        f"Bearer {create_access_token({'role': 'user'})}",
    ]
    for value in bad:
        LookupRepository.HISTORY.clear()
        _verify_call(endpoint, user_id=ME, headers={"Authorization": value})
        _assert_no_attributed_write(endpoint)


@pytest.mark.parametrize("endpoint", WRITE_ENDPOINTS)
@pytest.mark.parametrize("owner_input, expected_owner", [(ME, ME), ("+84 933 200 100", ME), (MY_ID, MY_ID)])
def test_signed_in_user_writes_and_reads_own_history(endpoint, owner_input, expected_owner):
    LookupRepository.HISTORY.clear()
    _verify_call(endpoint, user_id=owner_input, headers=_bearer())
    assert len(LookupRepository.HISTORY) == 1
    assert LookupRepository.HISTORY[0]["user_id"] == expected_owner
    records = client.get(URL, params={"user_id": owner_input}, headers=_bearer()).json()["data"]
    assert len(records) == 1
    assert records[0]["user_id"] == expected_owner


@pytest.mark.parametrize("endpoint", WRITE_ENDPOINTS)
@pytest.mark.parametrize("missing", [..., None, "", "   "])
def test_signed_in_check_without_user_id_does_not_auto_assign(endpoint, missing):
    LookupRepository.HISTORY.clear()
    _verify_call(endpoint, user_id=missing, headers=_bearer())
    _assert_no_attributed_write(endpoint)
    assert _values(client.get(URL, headers=_bearer())) == []


@pytest.mark.parametrize("endpoint", WRITE_ENDPOINTS)
def test_unauthenticated_write_follows_history_require_auth_flag(endpoint, monkeypatch):
    assert settings.HISTORY_REQUIRE_AUTH is False
    LookupRepository.HISTORY.clear()
    _verify_call(endpoint, user_id=ME)
    assert len(LookupRepository.HISTORY) == 1
    assert LookupRepository.HISTORY[0]["user_id"] == ME
    assert len(client.get(URL, params={"user_id": ME}).json()["data"]) == 1

    monkeypatch.setattr(settings, "HISTORY_REQUIRE_AUTH", True)
    LookupRepository.HISTORY.clear()
    _verify_call(endpoint, user_id=ME)
    _assert_no_attributed_write(endpoint)
    assert _error(client.get(URL, params={"user_id": ME})) == (401, "HISTORY_AUTH_REQUIRED")

    LookupRepository.HISTORY.clear()
    _verify_call(endpoint, user_id=ME, headers=_bearer())
    assert len(LookupRepository.HISTORY) == 1
    assert LookupRepository.HISTORY[0]["user_id"] == ME
    assert len(client.get(URL, params={"user_id": ME}, headers=_bearer()).json()["data"]) == 1
