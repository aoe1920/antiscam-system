import json
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.main import app
from backend.app.schemas.verification import RiskLevel
from backend.app.services.repositories import LookupRepository
from backend.app.services.scoring_service import ScoringService
from backend.app.services.url_service import UrlService

client = TestClient(app)

ME = "0933200300"
FAKE_BANK = "https://vietcombank-xacthuc.top/"
QR = "00020101021138570010A00000072701270006970422011300000000000010208QRIBFTTA53037045802VN6304"


def _qr_payload() -> str:
    crc = 0xFFFF
    for byte in QR.encode():
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return f"{QR}{crc:04X}"


@pytest.fixture(autouse=True)
def _empty(monkeypatch):
    monkeypatch.setattr(LookupRepository, "HISTORY", [])


def _post(path: str, body: dict) -> dict:
    res = client.post(f"/api/v1/verify/{path}", json=body)
    assert res.status_code == 200, res.text
    return res.json()["data"]


def _history() -> list:
    return client.get("/api/v1/verify/history", params={"user_id": ME}).json()["data"]


def _brief() -> list:
    keys = ("entity_type", "entity_value", "credit_score", "risk_level", "is_whitelisted", "channel")
    return [tuple(item[k] for k in keys) for item in _history()]


def test_link_check_reaches_the_account_history():
    _post("url", {"url": "vietcombank-xacthuc.top", "user_id": "+84 933 200 300", "channel": "ANDROID"})
    _post("url", {"url": "https://vietcombank.com.vn", "user_id": ME, "channel": "ANDROID"})
    assert _brief() == [
        ("domain", "https://vietcombank.com.vn/", 100.0, "SAFE", True, "ANDROID"),
        ("domain", FAKE_BANK, 5.0, "CRITICAL", False, "ANDROID"),
    ]


def test_qr_check_reaches_the_account_history():
    data = _post("vietqr", {"qr_payload": _qr_payload(), "user_id": ME, "channel": "WEB"})
    assert data["account_verification"]["is_whitelisted"] is False
    assert _brief() == [("vietqr", data["account_number"], 100.0, "SAFE", False, "WEB")]


@pytest.mark.parametrize("extra", [{}, {"user_id": None}, {"user_id": ""}, {"user_id": "  "}])
def test_checks_without_an_account_are_not_kept(extra):
    _post("url", {"url": FAKE_BANK, **extra})
    _post("vietqr", {"qr_payload": _qr_payload(), **extra})
    assert LookupRepository.HISTORY == []


def test_link_answer_says_whether_the_site_is_official():
    assert _post("url", {"url": "https://vietcombank.com.vn"})["is_whitelisted"] is True
    assert _post("url", {"url": FAKE_BANK})["is_whitelisted"] is False


def test_flagged_link_is_never_called_official(monkeypatch):
    monkeypatch.setattr(UrlService, "is_whitelisted_domain", classmethod(lambda cls, domain: True))
    flagged = {"normalized_url": FAKE_BANK, "domain": "vietcombank-xacthuc.top", "is_malicious": True, "url_penalty": 95.0}
    monkeypatch.setattr(UrlService, "inspect_url", classmethod(lambda cls, *_, **__: dict(flagged)))
    assert _post("url", {"url": FAKE_BANK})["is_whitelisted"] is False


def test_history_keeps_the_official_mark():
    _post("entity", {"entity_type": "phone_number", "value": "19009247", "user_id": ME})
    _post("entity", {"entity_type": "phone_number", "value": "0987654321", "user_id": ME})
    client.post("/api/v1/verify/post", params={"user_id": ME}, json={"content": "Xem tại https://vietcombank.com.vn"})
    assert [item["is_whitelisted"] for item in _history()] == [True, False, True]


@pytest.mark.parametrize(
    "penalty, malicious, expected",
    [
        (0, False, (100.0, RiskLevel.SAFE)),
        (20, False, (80.0, RiskLevel.SAFE)),
        (20.1, False, (79.9, RiskLevel.CAUTION)),
        (50, False, (50.0, RiskLevel.CAUTION)),
        (75, False, (25.0, RiskLevel.HIGH_RISK)),
        (75.1, False, (24.9, RiskLevel.CRITICAL)),
        (95, True, (5.0, RiskLevel.CRITICAL)),
        (40, True, (24.9, RiskLevel.CRITICAL)),
        (140, True, (0.0, RiskLevel.CRITICAL)),
        (-5, False, (100.0, RiskLevel.SAFE)),
    ],
)
def test_link_score_matches_what_the_apps_show(penalty, malicious, expected):
    assert ScoringService.score_url(penalty, malicious) == expected


def _stored(item: dict) -> dict:
    at = datetime.fromisoformat(item["created_at"]).strftime("%Y-%m-%d %H:%M:%S.%f+00")
    return {**item, "created_at": at}


def _use_store(monkeypatch, rows: list):
    monkeypatch.setattr(SupabasePgStore, "list_lookup_history", classmethod(lambda cls, user_id, limit=20: rows[:limit]))


def _save(value: str, user_id: str = ME) -> dict:
    return LookupRepository.save("phone_number", value, 100.0, "SAFE", {}, user_id=user_id)


def test_newest_check_shows_before_the_database_has_it(monkeypatch):
    first, second = _save("0987000001"), _save("0987000002")
    _save("0987000009", user_id="0933200999")
    _use_store(monkeypatch, [_stored(first)])
    assert [i["entity_value"] for i in _history()] == ["0987000002", "0987000001"]
    assert len(LookupRepository.list_history(ME, limit=1)) == 1
    _use_store(monkeypatch, [_stored(second), _stored(first)])
    assert [i["entity_value"] for i in _history()] == ["0987000002", "0987000001"]


def test_old_checks_beyond_the_limit_do_not_come_back(monkeypatch):
    old, new = _save("0987000001"), _save("0987000002")
    old["created_at"] = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    _use_store(monkeypatch, [_stored(new)])
    assert [i["entity_value"] for i in _history()] == ["0987000002"]


def test_database_row_keeps_id_time_and_official_mark(monkeypatch):
    sent = []

    class _Cursor:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def cursor(self):
            return self

        def execute(self, sql, params):
            sent.append((sql, params))

    @contextmanager
    def _connection(*_, **__):
        yield _Cursor()

    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", _connection)
    entry = {
        "id": "11111111-1111-1111-1111-111111111111",
        "user_id": ME,
        "channel": "ANDROID",
        "entity_type": "domain",
        "entity_value": FAKE_BANK,
        "credit_score": 5.0,
        "risk_level": "CRITICAL",
        "penalty_breakdown": {"url_penalty": 95.0},
        "is_whitelisted": True,
        "created_at": "2026-12-28T05:12:33.123456+00:00",
    }
    SupabasePgStore.insert_lookup_history(entry)
    sql, params = sent[0]
    assert sql.count("%s") == len(params)
    assert params[0] == entry["id"] and params[-1] == entry["created_at"]
    saved = next(json.loads(p) for p in params if isinstance(p, str) and p.startswith("{"))
    row = SupabasePgStore._history_item({"id": entry["id"], "penalty_breakdown": saved})
    assert row["is_whitelisted"] is True
    assert row["penalty_breakdown"] == {"url_penalty": 95.0}
    assert entry["penalty_breakdown"] == {"url_penalty": 95.0}


def test_old_database_rows_have_no_official_mark():
    assert "is_whitelisted" not in SupabasePgStore._history_item({"penalty_breakdown": {"graph_penalty": 0}})
    assert SupabasePgStore._history_item({"penalty_breakdown": None})["penalty_breakdown"] == {}
