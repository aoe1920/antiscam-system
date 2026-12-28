from fastapi.testclient import TestClient

from backend.app.core.runtime_infra import RateLimitGuard
from backend.app.main import app

client = TestClient(app)


def test_rate_limited_response_is_readable_by_the_web(monkeypatch):
    monkeypatch.setattr(RateLimitGuard, "check_request", classmethod(lambda cls, **_: (False, 20, 7)))
    res = client.post("/api/v1/auth/login", json={}, headers={"Origin": "https://web.example"})
    assert (res.status_code, res.json()["detail"]["code"]) == (429, "RATE_LIMIT_EXCEEDED")
    assert res.headers["access-control-allow-origin"] in ("*", "https://web.example")
    assert res.headers["retry-after"] == "7"
    assert res.headers["x-content-type-options"] == "nosniff"


def test_browser_preflight_does_not_use_up_the_rate_limit(monkeypatch):
    seen = []

    def _check(cls, **kwargs):
        seen.append(kwargs["method"])
        return True, 20, 0

    monkeypatch.setattr(RateLimitGuard, "check_request", classmethod(_check))
    preflight = client.options(
        "/api/v1/auth/login",
        headers={"Origin": "https://web.example", "Access-Control-Request-Method": "POST"},
    )
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] in ("*", "https://web.example")
    assert seen == []
    client.post("/api/v1/auth/login", json={}, headers={"Origin": "https://web.example"})
    assert seen == ["POST"]
