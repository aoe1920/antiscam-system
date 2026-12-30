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


OFFICIAL_SITES = """
    dichvucong.gov.vn bocongan.gov.vn vneid.gov.vn mps.gov.vn baohiemxahoi.gov.vn gdt.gov.vn
    thuedientu.gdt.gov.vn ncsc.gov.vn moet.gov.vn moh.gov.vn sbv.gov.vn hanoi.gov.vn danang.gov.vn
    chinhphu.vn baochinhphu.vn quochoi.vn csgt.vn cand.com.vn congan.com.vn tinnhiemmang.vn
    evn.com.vn evnhcmc.vn cskh.evnhcmc.vn evnhanoi.vn evnspc.vn cskh.evnspc.vn cskh.npc.com.vn cskh.cpc.vn
    vietcombank.com.vn vcbdigibank.vietcombank.com.vn vietinbank.vn bidv.com.vn agribank.com.vn
    mbbank.com.vn techcombank.com tpb.vn vpbank.com.vn sacombank.com.vn acb.com.vn vib.com.vn
    momo.vn zalopay.vn vnpay.vn napas.com.vn viettel.vn viettelmoney.vn viettelmoney.go.link
    km.vnptmoney.vn vnpt.com.vn vinaphone.com.vn mobifone.vn vnpost.vn viettelpost.vn ghn.vn
    shopee.vn tiki.vn lazada.vn vietnamairlines.com vtv.vn vov.vn tuoitre.vn vnexpress.net
""".split()


@pytest.mark.parametrize("site", OFFICIAL_SITES)
def test_official_sites_get_no_penalty(site):
    result = UrlService.inspect_url(site)
    assert (result["is_malicious"], result["url_penalty"]) == (False, 0.0)


@pytest.mark.parametrize(
    "site",
    [
        "event.com",
        "seven.org",
        "revnow.com",
        "evnfc.vn",
        "evn.at",
        "www.evn.bg",
        "evn.mk",
        "govtech.com",
        "mygov.com",
        "gov.uk",
        "www.gov.uk",
        "service.gov.uk",
        "gov.sg",
        "usa.gov",
        "travel.state.gov",
    ],
)
def test_names_that_only_look_like_agency_names_get_no_penalty(site):
    result = UrlService.inspect_url(site)
    assert (result["is_malicious"], result["url_penalty"]) == (False, 0.0)


@pytest.mark.parametrize(
    "site",
    [
        "gov.vn.dangky-dinhdanh.top",
        "evn-hoadon.vip",
        "bocongan-gov-vn.cc",
        "BOCONGAN-GOV-VN.CC",
        "thue.gov.vn.com",
        "hoso-govvn.com",
        "gplx-gov.vn",
        "dangky-gov.top",
        "evn.com.vn.hoadon.com",
        "bocongan.com",
    ],
)
def test_sites_posing_as_agencies_or_the_power_company_are_dangerous(site):
    result = UrlService.inspect_url(site)
    assert result["is_malicious"] is True
    assert result["url_penalty"] >= 85.0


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
