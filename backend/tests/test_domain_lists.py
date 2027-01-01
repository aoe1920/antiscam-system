import socket
import ssl
import time

import psycopg
import pytest
from fastapi.testclient import TestClient

from backend.app.core import net_guard
from backend.app.core.domain_store import DatabaseNeedsUpdate, DomainStore
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.domain_liveness_service import DomainLivenessService
from backend.app.services.official_domains import OfficialDomains
from backend.app.services.repositories import AuditRepository
from backend.app.services.url_service import UrlService
from backend.tests import fake_web

client = TestClient(app)

OFFICIAL_URL = "/api/v1/admin/official-domains"
MALICIOUS_URL = "/api/v1/admin/malicious-domains"
NEW_SITE = "nganhang-moi.vn"


@pytest.fixture(autouse=True)
def memory(monkeypatch):
    monkeypatch.setattr(OfficialDomains, "_rows", {})
    monkeypatch.setattr(OfficialDomains, "_next_refresh", 0.0)
    monkeypatch.setattr(AuditRepository, "LOGS", [])


@pytest.fixture
def web(monkeypatch):
    site = fake_web.install(monkeypatch)
    yield site
    site.close()


class _Table:
    """Stands in for the two domain tables."""

    def __init__(self):
        self.official = {}
        self.reported = {}
        self.error = None
        self.reads = 0

    def _ready(self):
        if self.error:
            raise self.error

    def list_official(self):
        self.reads += 1
        self._ready()
        return list(self.official.values())

    def save_official(self, domain, note, is_active):
        self._ready()
        row = {"domain": domain, "note": note, "is_active": is_active, "updated_at": "2026-12-31 08:00:00+00"}
        self.official[domain] = row
        return row

    def is_reported(self, domain):
        return domain in self.reported

    def next_to_check(self, limit):
        self._ready()
        return list(self.reported)[:limit]

    def save_live_status(self, found):
        for domain, status in found.items():
            self.reported[domain] = status or self.reported[domain]

    def list_malicious(self, keyword, live_status, limit, offset):
        self._ready()
        rows = [d for d, s in self.reported.items() if keyword in d and live_status in (None, s)]
        return [{"domain": d, "live_status": self.reported[d]} for d in rows[offset : offset + limit]], len(rows)


@pytest.fixture
def table(monkeypatch):
    stored = _Table()
    for name in ("list_official", "save_official", "is_reported", "next_to_check", "save_live_status", "list_malicious"):
        monkeypatch.setattr(DomainStore, name, staticmethod(getattr(stored, name)))
    monkeypatch.setattr(SupabasePgStore, "is_enabled", classmethod(lambda cls: True))
    monkeypatch.setattr(PgConnectionPool, "recently_failed", classmethod(lambda cls: False))
    return stored


def _add(domain: str, **extra):
    return client.post(OFFICIAL_URL, json={"domain": domain, **extra})


def _is_official(link: str) -> bool:
    return client.post("/api/v1/verify/url", json={"url": link}).json()["data"]["is_whitelisted"]


def _code(res) -> tuple:
    return res.status_code, res.json()["detail"]["code"]


@pytest.mark.parametrize("with_database", [False, True])
def test_added_site_counts_as_official_at_once(request, with_database):
    if with_database:
        request.getfixturevalue("table")
    assert _is_official(f"https://{NEW_SITE}/") is False
    res = _add(f"https://www.{NEW_SITE}/trang-chu", note="Ngân hàng mới")
    assert res.status_code == 200, res.text
    assert (res.json()["data"]["domain"], res.json()["data"]["built_in"]) == (NEW_SITE, False)
    assert _is_official(f"https://{NEW_SITE}/") is True
    assert _is_official(f"https://dangky.{NEW_SITE}/x") is True
    assert (AuditRepository.LOGS[0]["action"], AuditRepository.LOGS[0]["target_id"]) == ("ADD_OFFICIAL_DOMAIN", NEW_SITE)


def test_site_added_through_another_server_counts_within_a_minute(table, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr("backend.app.services.official_domains.time.monotonic", lambda: clock[0])
    assert OfficialDomains.REFRESH_SEC <= 60
    assert UrlService.is_whitelisted_domain(NEW_SITE) is False
    table.save_official(NEW_SITE, "", True)
    for _ in range(20):
        UrlService.is_whitelisted_domain(NEW_SITE)
    assert table.reads == 1
    clock[0] += 60
    assert UrlService.is_whitelisted_domain(NEW_SITE) is True


@pytest.mark.parametrize(
    "site",
    [
        f"{NEW_SITE}.dang-nhap.top",
        f"{NEW_SITE}-xacthuc.com",
        f"x{NEW_SITE}",
        "nganhang-moi.vn.com",
        "moi.vn",
        "vietcombank.com.vn.xacthuc.top",
        "xvietcombank.com.vn",
    ],
)
def test_site_that_only_contains_an_official_name_is_not_official(site):
    assert _add(NEW_SITE).status_code == 200
    assert UrlService.is_whitelisted_domain(site) is False


def test_site_switched_off_is_no_longer_official(table):
    assert _is_official("https://vietcombank.com.vn/") is True
    res = client.put(f"{OFFICIAL_URL}/vietcombank.com.vn", json={"is_active": False})
    assert res.json()["data"] == {
        "domain": "vietcombank.com.vn",
        "note": "",
        "is_active": False,
        "built_in": True,
        "updated_at": "2026-12-31 08:00:00+00",
    }
    assert _is_official("https://vietcombank.com.vn/") is False
    assert _is_official("https://bidv.com.vn/") is True
    client.put(f"{OFFICIAL_URL}/vietcombank.com.vn", json={"is_active": True, "note": "Bật lại"})
    assert _is_official("https://vietcombank.com.vn/") is True


@pytest.mark.parametrize("error", [StoreUnavailable(), DatabaseNeedsUpdate()])
def test_built_in_sites_stay_official_without_the_database(table, monkeypatch, error):
    table.error = error
    assert _is_official("https://vietcombank.com.vn/") is True
    assert _is_official(f"https://{NEW_SITE}/") is False
    table.error = None
    table.save_official(NEW_SITE, "", True)
    monkeypatch.setattr(OfficialDomains, "_next_refresh", 0.0)
    assert _is_official(f"https://{NEW_SITE}/") is True
    table.error = error
    monkeypatch.setattr(OfficialDomains, "_next_refresh", 0.0)
    assert _is_official(f"https://{NEW_SITE}/") is True


def test_database_known_to_be_down_is_not_asked(table, monkeypatch):
    monkeypatch.setattr(PgConnectionPool, "recently_failed", classmethod(lambda cls: True))
    assert _is_official("https://vietcombank.com.vn/") is True
    assert table.reads == 0


@pytest.mark.parametrize(
    "domain, code",
    [
        ("khong phai ten mien", "INVALID_DOMAIN"),
        ("localhost", "INVALID_DOMAIN"),
        ("127.0.0.1", "INVALID_DOMAIN"),
        ("ftp://abc.vn", "INVALID_DOMAIN"),
        ("com.vn", "SHARED_DOMAIN"),
        ("gov.vn", "SHARED_DOMAIN"),
        ("bit.ly", "SHARED_DOMAIN"),
        ("vercel.app", "SHARED_DOMAIN"),
    ],
)
def test_unusable_or_shared_domain_is_refused(domain, code):
    assert _code(_add(domain)) == (400, code)


def test_known_or_reported_domain_is_refused(table):
    assert _code(_add("vietcombank.com.vn")) == (409, "DOMAIN_EXISTS")
    table.reported["lua-dao.example.com"] = "ALIVE"
    assert _code(_add("lua-dao.example.com")) == (409, "DOMAIN_REPORTED")
    assert _code(client.put(f"{OFFICIAL_URL}/khong-co.vn", json={"is_active": True})) == (404, "DOMAIN_NOT_FOUND")


def test_list_shows_built_in_and_added_sites(table):
    _add(NEW_SITE, note="Ngân hàng mới")
    items = {item["domain"]: item for item in client.get(OFFICIAL_URL).json()["data"]}
    assert len(items) == len(UrlService.BUILT_IN_OFFICIAL) + 1
    assert (items[NEW_SITE]["note"], items[NEW_SITE]["built_in"]) == ("Ngân hàng mới", False)
    assert items["bidv.com.vn"] == {"domain": "bidv.com.vn", "note": "", "is_active": True, "built_in": True, "updated_at": None}


@pytest.mark.parametrize(
    "call",
    [
        lambda: client.get(OFFICIAL_URL),
        lambda: _add(NEW_SITE),
        lambda: client.get(MALICIOUS_URL),
        lambda: client.post(f"{MALICIOUS_URL}/check"),
    ],
)
def test_missing_tables_are_reported_clearly(table, call):
    table.error = DatabaseNeedsUpdate()
    res = call()
    assert _code(res) == (503, "DATABASE_NEEDS_UPDATE")
    assert "07-domains.sql" in res.json()["detail"]["message"]


def test_missing_table_is_told_apart_from_a_lost_database(monkeypatch):
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    for raised, expected in (
        (psycopg.errors.UndefinedTable("official_domains"), DatabaseNeedsUpdate),
        (psycopg.errors.UndefinedColumn("live_status"), DatabaseNeedsUpdate),
        (psycopg.OperationalError("lost"), StoreUnavailable),
    ):

        def _fail(cls, dsn, error=raised, **_):
            raise error

        monkeypatch.setattr(PgConnectionPool, "connection", classmethod(_fail))
        with pytest.raises(StoreUnavailable) as caught:
            DomainStore.list_official()
        assert type(caught.value) is expected


@pytest.mark.parametrize("role, status", [(None, 401), ("user", 403)])
def test_only_administrators_manage_domains(monkeypatch, role, status):
    monkeypatch.setattr("backend.app.core.config.settings.APP_ENV", "production")
    headers = {"Authorization": f"Bearer {create_access_token({'sub': 'u', 'phone': '0933200700', 'role': role})}"} if role else {}
    assert client.get(OFFICIAL_URL, headers=headers).status_code == status
    assert client.post(OFFICIAL_URL, json={"domain": NEW_SITE}, headers=headers).status_code == status
    assert client.get(MALICIOUS_URL, headers=headers).status_code == status
    assert client.post(f"{MALICIOUS_URL}/check", headers=headers).status_code == status


def _raise(error: Exception):
    def run(*_, **__):
        raise error

    return run


def test_site_that_answers_is_alive_and_only_headers_are_asked(web):
    web.answer("lua-dao.example.com/", "404 Not Found", body=b"x" * 100_000)
    assert DomainLivenessService.check("lua-dao.example.com") == "ALIVE"
    assert web.requests == ["HEAD lua-dao.example.com/"]


def test_site_whose_proxy_lost_it_is_dead(web):
    web.answer("lua-dao.example.com/", "522 Connection Timed Out")
    assert DomainLivenessService.check("lua-dao.example.com") == "DEAD"


def test_site_on_the_older_protocol_only_is_alive(web, monkeypatch):
    monkeypatch.setattr(
        net_guard,
        "_dial",
        lambda address, port, timeout: web.dial(address, port, timeout) if port == 80 else _raise(ConnectionRefusedError())(),
    )
    web.answer("lua-dao.example.com/", "200 OK")
    assert DomainLivenessService.check("lua-dao.example.com") == "ALIVE"


def test_site_with_a_broken_certificate_still_counts_as_alive(web, monkeypatch):
    class _Refuses:
        wrap_socket = _raise(ssl.SSLCertVerificationError("expired"))

    monkeypatch.setattr(net_guard, "_TLS", _Refuses())
    assert DomainLivenessService.check("lua-dao.example.com") == "ALIVE"


def test_site_nobody_answers_for_is_dead(web, monkeypatch):
    monkeypatch.setattr(net_guard, "_dial", _raise(ConnectionRefusedError()))
    assert DomainLivenessService.check("lua-dao.example.com") == "DEAD"


def test_name_that_no_longer_exists_is_dead_but_a_silent_name_server_tells_nothing(monkeypatch):
    monkeypatch.setattr(net_guard, "_lookup", _raise(socket.gaierror(socket.EAI_NONAME, "gone")))
    assert DomainLivenessService.check("lua-dao.example.com") == "DEAD"
    monkeypatch.setattr(net_guard, "_lookup", _raise(socket.gaierror(socket.EAI_AGAIN, "try again")))
    assert DomainLivenessService.check("lua-dao.example.com") is None


@pytest.mark.parametrize("address", ["127.0.0.1", "10.0.0.5", "169.254.169.254", "::1", "::ffff:127.0.0.1"])
def test_check_never_connects_to_an_internal_address(web, address):
    web.addresses["lua-dao.example.com"] = [address]
    assert DomainLivenessService.check("lua-dao.example.com") == "DEAD"
    assert (web.dialed, web.requests) == ([], [])


def test_dead_domain_is_marked_and_still_flagged(table, web, monkeypatch):
    table.reported = {"chet.example.com": "UNKNOWN", "song.example.com": "UNKNOWN", "im-lang.example.com": "ALIVE"}
    web.addresses["chet.example.com"] = _raise(socket.gaierror(socket.EAI_NONAME, "gone"))
    web.addresses["im-lang.example.com"] = _raise(socket.gaierror(socket.EAI_AGAIN, "try again"))
    res = client.post(f"{MALICIOUS_URL}/check")
    assert res.json()["data"] == [
        {"domain": "chet.example.com", "live_status": "DEAD"},
        {"domain": "song.example.com", "live_status": "ALIVE"},
        {"domain": "im-lang.example.com", "live_status": "UNKNOWN"},
    ]
    assert table.reported == {"chet.example.com": "DEAD", "song.example.com": "ALIVE", "im-lang.example.com": "ALIVE"}
    dead = client.get(MALICIOUS_URL, params={"live_status": "DEAD"}).json()["data"]
    assert (dead["total"], dead["items"][0]["domain"]) == (1, "chet.example.com")
    monkeypatch.setattr(
        SupabasePgStore,
        "find_malicious_domain",
        classmethod(lambda cls, d: {"threat_type": "PHISHING", "target_brand": None} if d in table.reported else None),
    )
    assert client.post("/api/v1/verify/url", json={"url": "https://chet.example.com/"}).json()["data"]["is_malicious"] is True


def test_check_is_quick_with_many_silent_sites(table, monkeypatch):
    monkeypatch.setattr(DomainLivenessService, "SECONDS_PER_TRY", 0.2)
    monkeypatch.setattr(net_guard, "_lookup", lambda host, port: time.sleep(0.4) or [fake_web.PUBLIC])
    table.reported = {f"trang-{n}.example.com": "ALIVE" for n in range(30)}
    started = time.monotonic()
    assert len(client.post(f"{MALICIOUS_URL}/check", json={"limit": 20}).json()["data"]) == 20
    assert time.monotonic() - started < 3
    assert client.post(f"{MALICIOUS_URL}/check", json={"limit": 21}).status_code == 422
