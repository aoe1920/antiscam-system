import socket
import time

import pytest
from fastapi.testclient import TestClient

from backend.app.core import net_guard
from backend.app.core.pg_store import SupabasePgStore
from backend.app.main import app
from backend.app.schemas.verification import RiskLevel, VerifyPostRequest
from backend.app.services.nlp_service import NLPService
from backend.app.services.repositories import LookupRepository
from backend.app.services.short_link_service import ShortLinkService
from backend.app.services.threat_feed_service import ThreatFeedSyncService
from backend.app.services.url_service import GoogleSafeBrowsingAdapter, UrlService
from backend.app.services.verification_service import VerificationService
from backend.tests import fake_web

client = TestClient(app)
service = VerificationService()

SCAM = "https://vietcombank-xacthuc.top/dang-nhap?ma=1"
OFFICIAL = "https://www.vietcombank.com.vn/khuyen-mai"
ME = "0933200500"
PRIVATE = [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.9",
    "192.168.1.1",
    "169.254.169.254",
    "100.100.100.200",
    "168.63.129.16",
    "192.0.0.192",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::7f00:1",
    "64:ff9b::7f00:1",
    "64:ff9b::a9fe:a9fe",
    "2002:7f00:1::",
    "2001:0:7f00:1::1",
    "fe80::1",
    "fe80::1%eth0",
    "fd00:ec2::254",
    "fec0::1",
    "ff02::1",
    "",
    "bit.ly",
]


@pytest.fixture(autouse=True)
def web(monkeypatch):
    monkeypatch.setattr(LookupRepository, "HISTORY", [])
    site = fake_web.install(monkeypatch)
    yield site
    site.close()


def _check(url: str, **extra) -> dict:
    res = client.post("/api/v1/verify/url", json={"url": url, **extra})
    assert res.status_code == 200, res.text
    return res.json()["data"]


def _post(text: str):
    return service.verify_post(VerifyPostRequest(content=text))


def _assert_unseen(data: dict):
    assert data["is_short_link"] is True
    assert (data["destination_domain"], data["destination_url"]) == (None, None)
    assert (data["is_malicious"], data["is_whitelisted"], data["url_penalty"]) == (False, False, 40.0)
    assert "chưa xem được trang đích" in data["note"]


@pytest.mark.parametrize("link", ["https://bit.ly/abc", "bit.ly/abc", "http://www.bit.ly/abc", "HTTPS://BIT.LY/abc"])
def test_short_link_to_a_scam_page_is_dangerous_and_names_the_page(web, link):
    web.redirect("bit.ly/abc", SCAM)
    web.redirect("www.bit.ly/abc", SCAM)
    data = _check(link)
    assert (data["is_malicious"], data["threat_type"], data["target_brand"]) == (True, "FAKE_BANK", "VIETCOMBANK")
    assert (data["domain"], data["destination_domain"]) == ("bit.ly", "vietcombank-xacthuc.top")
    assert data["destination_url"] == "https://vietcombank-xacthuc.top/dang-nhap"
    assert data["is_whitelisted"] is False


def test_message_with_a_short_link_to_a_scam_page_names_the_page(web):
    web.redirect("bit.ly/abc", SCAM)
    result = _post("Chào bạn, xem ngay bit.ly/abc nhé")
    assert (result.risk_level, result.trigger_sos) == (RiskLevel.CRITICAL, True)
    assert any("vietcombank-xacthuc.top" in pattern for pattern in result.detected_patterns)
    assert "link rút gọn dẫn tới trang nguy hiểm vietcombank-xacthuc.top" in result.message


def test_reported_page_behind_a_short_link_is_dangerous(web, monkeypatch):
    web.redirect("bit.ly/abc", "https://trang-da-bao-cao.example.com/")
    monkeypatch.setattr(
        SupabasePgStore,
        "find_malicious_domain",
        classmethod(lambda cls, d: {"threat_type": "PHISHING", "target_brand": None} if d.startswith("trang-da") else None),
    )
    data = _check("https://bit.ly/abc")
    assert (data["is_malicious"], data["matched_technique"]) == (True, "BLACKLIST_DB")


@pytest.mark.parametrize("reported", [False, True])
def test_short_link_to_an_official_page_is_not_flagged(web, monkeypatch, reported):
    web.redirect("bit.ly/abc", OFFICIAL)
    known = {"threat_type": "PHISHING", "target_brand": None} if reported else None
    monkeypatch.setattr(
        SupabasePgStore, "find_malicious_domain", classmethod(lambda cls, d: known if d == "bit.ly" else None)
    )
    data = _check("https://bit.ly/abc")
    assert (data["is_malicious"], data["url_penalty"], data["is_whitelisted"]) == (False, 0.0, True)
    assert data["destination_domain"] == "vietcombank.com.vn"
    result = _post("Xem ưu đãi tại https://bit.ly/abc")
    assert (result.risk_level, result.is_whitelisted) == (RiskLevel.SAFE, True)


def test_short_link_known_to_safe_browsing_stays_dangerous(web):
    web.redirect("bit.ly/abc", OFFICIAL)

    class _Known(GoogleSafeBrowsingAdapter):
        def check_url(self, normalized_url, simulate_error=False):
            return {"available": True, "is_threat": "bit.ly" in normalized_url, "threat_type": "SOCIAL_ENGINEERING"}

    assert UrlService.inspect_url("https://bit.ly/abc", adapter=_Known())["is_malicious"] is True


def test_reported_short_domain_stays_dangerous_when_the_page_is_unknown(web, monkeypatch):
    web.redirect("bit.ly/abc", "https://trang-la.example.com/")
    monkeypatch.setattr(
        SupabasePgStore,
        "find_malicious_domain",
        classmethod(lambda cls, d: {"threat_type": "PHISHING", "target_brand": None} if d == "bit.ly" else None),
    )
    assert _check("https://bit.ly/abc")["is_malicious"] is True


@pytest.mark.parametrize("address", PRIVATE)
def test_addresses_outside_the_public_internet_are_recognized(address):
    assert net_guard.is_public_address(address) is False


@pytest.mark.parametrize("address", [fake_web.PUBLIC, "8.8.8.8", "2606:4700::6810:84e5", "2a03:2880:f10c::1"])
def test_public_addresses_are_recognized(address):
    assert net_guard.is_public_address(address) is True


@pytest.mark.parametrize("address", ["127.0.0.1", "10.0.0.5", "169.254.169.254", "::1", "::ffff:10.0.0.1", "64:ff9b::a00:1"])
def test_no_connection_is_made_to_an_internal_address(web, address):
    web.redirect("bit.ly/abc", SCAM)
    web.addresses["bit.ly"] = [address]
    _assert_unseen(_check("https://bit.ly/abc"))
    web.addresses["bit.ly"] = [fake_web.PUBLIC, address]
    _assert_unseen(_check("https://bit.ly/abc"))
    assert web.dialed == []


@pytest.mark.parametrize(
    "target",
    [
        "http://127.0.0.1/",
        "http://localhost/",
        "http://localhost:8000/admin",
        "http://[::1]/",
        "http://[::ffff:169.254.169.254]/latest/meta-data/",
        "http://169.254.169.254/latest/meta-data/",
        "http://192.168.1.1/",
        "http://may-chu-noi-bo.example.com/",
    ],
)
def test_page_at_an_internal_address_is_refused(web, monkeypatch, target):
    web.addresses["may-chu-noi-bo.example.com"] = ["10.0.0.5"]
    web.addresses["localhost"] = ["127.0.0.1"]
    monkeypatch.setattr(
        net_guard, "_lookup", lambda host, port: [host] if host[0].isdigit() or ":" in host else web.lookup(host, port)
    )
    web.redirect("bit.ly/abc", target)
    _assert_unseen(_check("https://bit.ly/abc"))
    assert web.dialed == [(fake_web.PUBLIC, 443)]


def test_internal_address_in_the_middle_stops_the_trip(web):
    web.redirect("bit.ly/abc", "https://tinyurl.com/xyz")
    web.redirect("tinyurl.com/xyz", OFFICIAL)
    web.addresses["tinyurl.com"] = ["10.0.0.5"]
    _assert_unseen(_check("https://bit.ly/abc"))
    assert web.requests == ["HEAD bit.ly/abc"]


def test_connection_uses_the_address_that_was_checked(web):
    answers = [[fake_web.PUBLIC], ["127.0.0.1"], ["127.0.0.1"]]
    web.addresses["bit.ly"] = lambda: answers.pop(0)
    web.redirect("bit.ly/abc", OFFICIAL)
    assert _check("https://bit.ly/abc")["destination_domain"] == "vietcombank.com.vn"
    assert web.dialed == [(fake_web.PUBLIC, 443)]
    assert web.lookups.count("bit.ly") == 1


def test_name_changing_to_an_internal_address_between_steps_is_refused(web):
    answers = [[fake_web.PUBLIC], ["127.0.0.1"]]
    web.addresses["bit.ly"] = lambda: answers.pop(0)
    web.redirect("bit.ly/abc", "https://bit.ly/def")
    web.redirect("bit.ly/def", OFFICIAL)
    _assert_unseen(_check("https://bit.ly/abc"))
    assert web.dialed == [(fake_web.PUBLIC, 443)]


@pytest.mark.parametrize("hops, seen", [(5, True), (6, False)])
def test_at_most_five_redirects(web, hops, seen):
    assert ShortLinkService.MAX_REDIRECTS == 5
    for step in range(1, hops):
        web.redirect(f"bit.ly/{step}", f"/{step + 1}", code=302)
    web.redirect(f"bit.ly/{hops}", OFFICIAL)
    data = _check("https://bit.ly/1")
    assert (data["destination_domain"] is not None) is seen
    assert len(web.requests) == 5


def test_slow_site_does_not_hold_the_answer(web, monkeypatch):
    assert ShortLinkService.BUDGET_SEC == 3.0
    monkeypatch.setattr(ShortLinkService, "BUDGET_SEC", 0.5)
    web.redirect("bit.ly/abc", OFFICIAL)
    web.pause = 0.1
    started = time.monotonic()
    _assert_unseen(_check("https://bit.ly/abc"))
    assert time.monotonic() - started < 1.5


def test_slow_name_server_does_not_hold_the_answer(web, monkeypatch):
    monkeypatch.setattr(ShortLinkService, "BUDGET_SEC", 0.3)
    web.addresses["bit.ly"] = lambda: time.sleep(1.0) or [fake_web.PUBLIC]
    started = time.monotonic()
    _assert_unseen(_check("https://bit.ly/abc"))
    assert time.monotonic() - started < 0.9


def test_links_in_one_message_share_the_time(web, monkeypatch):
    monkeypatch.setattr(ShortLinkService, "BUDGET_SEC", 0.5)
    web.pause = 0.1
    started = time.monotonic()
    result = _post("Xem " + " ".join(f"https://bit.ly/a{i}" for i in range(12)))
    assert time.monotonic() - started < 2.0
    assert result.risk_level == RiskLevel.CAUTION


def test_page_content_is_never_downloaded(web):
    web.redirect("bit.ly/abc", OFFICIAL)
    _check("https://bit.ly/abc")
    assert web.requests == ["HEAD bit.ly/abc"]
    web.requests.clear()
    web.answer("HEAD cutt.ly/abc", "405 Method Not Allowed")
    web.redirect("GET cutt.ly/abc", OFFICIAL)
    assert _check("https://cutt.ly/abc")["destination_domain"] == "vietcombank.com.vn"
    assert web.requests == ["HEAD cutt.ly/abc", "GET cutt.ly/abc"]


def test_only_the_headers_are_read(web, monkeypatch):
    web.answer("bit.ly/abc", "200 OK", body=b"x" * 2_000_000)
    read = []
    real = fake_web.FakeWeb.dial

    def _dial(address, port, timeout):
        conn = real(web, address, port, timeout)

        class _Counting:
            def recv(self, size):
                data = conn.recv(size)
                read.append(len(data))
                return data

            def __getattr__(self, name):
                return getattr(conn, name)

        return _Counting()

    monkeypatch.setattr(net_guard, "_dial", _dial)
    _assert_unseen(_check("https://bit.ly/abc"))
    assert sum(read) <= 1024


def test_endless_headers_are_cut_off(web):
    web.pages["bit.ly/abc"] = b"HTTP/1.1 301 Moved\r\n" + b"X-A: " + b"a" * 60_000
    _assert_unseen(_check("https://bit.ly/abc"))


@pytest.mark.parametrize(
    "target",
    ["", "intent://abc#Intent;end", "javascript:alert(1)", "ftp://abc.vn/x", "https://bit.ly/", "https://a:b@abc.vn/", "https://", "//"],
)
def test_unusable_target_counts_as_unseen(web, target):
    web.redirect("bit.ly/abc", target)
    _assert_unseen(_check("https://bit.ly/abc"))


def test_unseen_page_is_caution_and_never_called_safe(web):
    web.answer("bit.ly/abc", "404 Not Found")
    _assert_unseen(_check("https://bit.ly/abc", user_id=ME))
    assert (LookupRepository.HISTORY[0]["risk_level"], LookupRepository.HISTORY[0]["is_whitelisted"]) == ("CAUTION", False)
    result = _post("Mời bạn xem bit.ly/abc nhé")
    assert (result.risk_level, result.trigger_sos, result.is_whitelisted) == (RiskLevel.CAUTION, False, False)
    assert "Chưa xem được trang mà link rút gọn dẫn tới" in result.message
    assert "Link rút gọn bit.ly: chưa xem được trang đích" in result.detected_patterns


def test_message_that_is_risky_by_itself_also_says_the_page_was_not_seen(web):
    web.answer("bit.ly/abc", "404 Not Found")
    result = _post("Công an điều tra yêu cầu chuyển tiền vào tài khoản tạm giữ để xác minh trong sạch, xem lệnh bắt tại bit.ly/abc")
    assert result.risk_level != RiskLevel.SAFE
    assert "Dấu hiệu" in result.message
    assert result.message.endswith("Chưa xem được trang mà link rút gọn dẫn tới.")


def test_site_with_a_wrong_certificate_is_not_trusted(web, monkeypatch):
    class _Refuses:
        def wrap_socket(self, conn, server_hostname):
            import ssl

            raise ssl.SSLCertVerificationError("hostname mismatch")

    monkeypatch.setattr(net_guard, "_TLS", _Refuses())
    web.redirect("bit.ly/abc", OFFICIAL)
    _assert_unseen(_check("https://bit.ly/abc"))


def test_destination_without_an_address_is_still_judged_by_name(web):
    web.redirect("bit.ly/abc", SCAM)

    def _gone():
        raise socket.gaierror(socket.EAI_NONAME, "no such name")

    web.addresses["vietcombank-xacthuc.top"] = _gone
    assert _check("https://bit.ly/abc")["is_malicious"] is True


def test_ordinary_links_and_calls_never_open_anything(web):
    for link in ("https://vietcombank.com.vn/x", "https://abc-xyz.shop/x", "https://bit.ly", "https://bit.ly/", "https://abc.vn/bit.ly/x"):
        assert "is_short_link" not in _check(link)
    client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": "0900000123"})
    _post("Chuyển cọc giữ phòng ngay vào STK 0900000123, xem https://abc-xyz.shop")
    call = client.post(
        "/api/v1/verify/audio", data={"transcript_text": "Anh mở https://bit.ly/abc giúp em", "is_realtime_call": "true"}
    )
    assert call.status_code == 200
    assert (web.lookups, web.dialed) == ([], [])


@pytest.mark.parametrize(
    "text, links",
    [
        ("Bấm bit.ly/abc123 nhé", ["bit.ly/abc123"]),
        ("Bấm (Bit.ly/abc123).", ["Bit.ly/abc123"]),
        ("Vào is.gd/x1, rồi gg.gg/12ab", ["gg.gg/12ab", "is.gd/x1"]),
        ("Xem tinyurl.com/xyz và https://bit.ly/a", ["https://bit.ly/a", "tinyurl.com/xyz"]),
        ("Tài khoản bit.ly của tôi", []),
        ("https://abc.vn/bit.ly/abc", ["https://abc.vn/bit.ly/abc"]),
        ("rabbit.ly/abc", []),
    ],
)
def test_short_links_in_a_message_are_found(text, links):
    assert NLPService.extract_vietnamese_entities(text)["urls"] == links


def test_feeds_do_not_put_a_shared_short_domain_on_the_list():
    assert ThreatFeedSyncService.extract_clean_domain("https://bit.ly/abc") is None
    assert ThreatFeedSyncService.extract_clean_domain("https://abc-xyz.shop/a") is not None
