import pytest

from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.url_service import UrlService


@pytest.mark.parametrize(
    "url",
    [
        "https://viettel.vn/dv",
        "https://www.sacombank.com",
        "https://dichvucong.hochiminhcity.gov.vn",
        "https://dichvucong.bocongan.gov.vn",
        "https://csgt.example.gov.vn/phat-nguoi",
        "https://dantri.com.vn/xa-hoi/tra-cuu-phat-nguoi.htm",
    ],
)
def test_real_official_sites_are_not_called_fake(url):
    result = UrlService.inspect_url(url)
    assert (result["is_malicious"], result["url_penalty"]) == (False, 0.0)


@pytest.mark.parametrize(
    "url",
    [
        "https://dichvucong-gov.vn",
        "https://dichvucong.gov.vn.xac-minh.top",
        "https://dichvuconggov.vn",
        "https://viettel.vn.nhan-qua.com",
        "https://fake-sacombank.com",
    ],
)
def test_lookalikes_of_official_sites_are_still_caught(url):
    assert UrlService.inspect_url(url)["is_malicious"] is True


def test_reported_government_site_is_still_blocked(monkeypatch):
    monkeypatch.setattr(
        SupabasePgStore,
        "find_malicious_domain",
        classmethod(lambda cls, domain: {"threat_type": "PHISHING", "target_brand": None}),
    )
    result = UrlService.inspect_url("https://xa-abc.example.gov.vn")
    assert (result["is_malicious"], result["matched_technique"]) == (True, "BLACKLIST_DB")
