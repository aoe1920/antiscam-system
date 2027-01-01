from datetime import datetime, timedelta, timezone

import psycopg
import pytest
from fastapi.testclient import TestClient

from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.repositories import LookupRepository

client = TestClient(app)

URL = "/api/v1/verify/history"
ME, OTHER = "0933200600", "0933200601"
START = datetime(2026, 12, 1, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def history(monkeypatch):
    monkeypatch.setattr(LookupRepository, "HISTORY", [])


def _bearer(phone: str = ME) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': f'usr-{phone}', 'phone': phone, 'role': 'user'})}"}


def _save(value: str, entity_type: str = "text", level: str = "SAFE", owner: str = ME, minute: int = 0, **extra) -> dict:
    record = LookupRepository.save(entity_type, value, 50.0, level, {}, user_id=owner, **extra)
    record["created_at"] = (START + timedelta(minutes=minute)).isoformat()
    return record


def _page(**params) -> dict:
    res = client.get(URL, params=params, headers=_bearer())
    assert res.status_code == 200, res.text
    return res.json()


def _found(query: str) -> list:
    return [item["entity_value"] for item in _page(q=query)["data"]]


def test_entry_older_than_the_newest_hundred_is_found():
    _save("Tuyển cộng tác viên chốt đơn", minute=0)
    for n in range(1, 151):
        _save(f"Tin số {n}", minute=n)
    assert "Tuyển cộng tác viên chốt đơn" not in [item["entity_value"] for item in _page(limit=100)["data"]]
    assert _found("chốt đơn") == ["Tuyển cộng tác viên chốt đơn"]


@pytest.mark.parametrize("params, at_once", [({}, 1), ({"q": "tin"}, 5)])
def test_pages_hold_every_entry_once(params, at_once):
    for n in range(75):
        _save(f"Tin {n}", minute=n // at_once)
    seen, cursor = [], None
    for _ in range(20):
        page = _page(limit=10, **params, **({"cursor": cursor} if cursor else {}))
        seen += [item["entity_value"] for item in page["data"]]
        cursor = page["next_cursor"]
        if cursor is None:
            break
    assert cursor is None
    assert sorted(seen) == sorted(f"Tin {n}" for n in range(75))


def test_entry_added_while_paging_moves_nothing():
    for n in range(30):
        _save(f"Tin {n}", minute=n)
    first = _page(q="tin", limit=10)
    _save("Tin mới", minute=99)
    second = _page(q="tin", limit=10, cursor=first["next_cursor"])
    assert [item["entity_value"] for item in second["data"]] == [f"Tin {n}" for n in range(19, 9, -1)]


@pytest.mark.parametrize("query", ["lừa đảo", "LỪA ĐẢO", "lua dao", "Lua  Dao", "đảo lừa"])
def test_search_ignores_case_accents_and_word_order(query):
    _save("Cảnh báo LỪA ĐẢO chuyển tiền")
    _save("Hẹn gặp ở quán cà phê")
    assert _found(query) == ["Cảnh báo LỪA ĐẢO chuyển tiền"]


@pytest.mark.parametrize("query, expected", [("100%", "Lãi 100% mỗi tháng"), ("a_b", "Mã a_b"), ("'", "Tin của 'Lan'"), ("\\", "Ổ C:\\tam"), ('"', 'Gói "vàng"')])
def test_special_characters_mean_themselves(query, expected):
    for value in ("Lãi 100% mỗi tháng", "Mã a_b", "Tin của 'Lan'", "Ổ C:\\tam", 'Gói "vàng"', "Lãi 1000 mỗi axb"):
        _save(value)
    assert _found(query) == [expected]


def test_numbers_kinds_and_levels_are_searchable():
    _save("0900000612", "phone_number", "CRITICAL", minute=1)
    _save("970400000612", "bank_account", "CAUTION", minute=2)
    _save("vietcombank.com.vn", "domain", "SAFE", minute=3, is_whitelisted=True)
    _save("trang-la.example.com", "domain", "SAFE", minute=4)
    assert _found("0900 000.612") == ["0900000612"]
    assert _found("000612") == ["970400000612", "0900000612"]
    assert _found("sđt") == ["0900000612"]
    assert _found("nguy hiểm") == ["0900000612"]
    assert _found("thận trọng") == ["970400000612"]
    assert _found("an toàn") == ["vietcombank.com.vn"]
    assert _found("chưa rõ") == ["trang-la.example.com"]


def test_search_never_leaves_the_own_account():
    _save("Tin chung của tôi", minute=1)
    _save("Tin chung của người khác", owner=OTHER, minute=2)
    assert _found("tin chung") == ["Tin chung của tôi"]
    assert client.get(URL, params={"q": "tin"}).status_code == 401
    refused = client.get(URL, params={"q": "tin", "user_id": OTHER}, headers=_bearer())
    assert (refused.status_code, refused.json()["detail"]["code"]) == (403, "HISTORY_IDENTITY_MISMATCH")
    theirs = client.get(URL, params={"limit": 1}, headers=_bearer(OTHER)).json()["next_cursor"]
    assert [item["entity_value"] for item in _page(q="tin", cursor=theirs)["data"]] == ["Tin chung của tôi"]


@pytest.mark.parametrize("cursor", ["abc", "|", "2026-12-01|x", "2026-12-01T00:00:00|11111111-1111-4111-8111-111111111111"])
def test_unknown_cursor_is_refused(cursor):
    res = client.get(URL, params={"cursor": cursor}, headers=_bearer())
    assert (res.status_code, res.json()["detail"]["code"]) == (400, "INVALID_CURSOR")


def test_calls_without_the_new_parameters_answer_as_before():
    _save("0900000612", "phone_number", minute=1)
    _save("0900000613", "phone_number", minute=2)
    body = client.get(URL, params={"user_id": ME, "limit": 100}, headers=_bearer()).json()
    assert [item["entity_value"] for item in body["data"]] == ["0900000613", "0900000612"]
    assert (body["success"], body["next_cursor"]) == (True, None)


def test_lost_database_is_not_shown_as_no_result(monkeypatch):
    def _down(cls, dsn, **_):
        raise psycopg.OperationalError("connection refused")

    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(PgConnectionPool, "connection", classmethod(_down))
    res = client.get(URL, params={"q": "tin"}, headers=_bearer())
    assert (res.status_code, res.json()["detail"]["code"]) == (503, "DATABASE_UNAVAILABLE")


def test_pasted_message_is_kept_short_with_its_numbers_hidden():
    message = "Chuyển cọc 3.000.000đ vào STK 9704 0000 0615 trước ngày 31.12.2026, gọi 0900.000.614 nhé. " + "Nhanh tay kẻo hết phòng. " * 20
    sent = client.post("/api/v1/verify/post", json={"content": message}, params={"user_id": ME}, headers=_bearer())
    assert sent.json()["data"]["risk_level"] != "SAFE"
    kept = _page()["data"][0]["entity_value"]
    assert kept.startswith("Chuyển cọc 3.000.000đ vào STK ***615 trước ngày 31.12.2026, gọi ***614 nhé.")
    assert (len(kept), kept[-1]) == (120, "…")


def test_numbers_checked_on_their_own_are_kept_whole():
    client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "0900000616", "user_id": ME},
        headers=_bearer(),
    )
    assert _found("0900000616") == ["0900000616"]
