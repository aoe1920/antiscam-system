import time

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.schemas.verification import RiskLevel, VerifyPostRequest
from backend.app.services.nlp_service import NLPService
from backend.app.services.repositories import LookupRepository
from backend.app.services.scoring_service import ScoringService
from backend.app.services.url_service import UrlService
from backend.app.services.verification_service import VerificationService

client = TestClient(app)
service = VerificationService()


def _check(text: str):
    return service.verify_post(VerifyPostRequest(content=text))


def _urls(text: str) -> list:
    return NLPService.extract_vietnamese_entities(text)["urls"]


@pytest.mark.parametrize(
    "text",
    [
        "https://vietcombank-xacthuc.top",
        "Chào bạn, mời bạn xem https://vietcombank-xacthuc.top nhé",
        "Mời bạn xem vietcombank-xacthuc.top nhé",
        "Mời bạn xem HTTPS://Vietcombank-xacthuc.top nhé",
        "Mời bạn xem vietcombank-xacthuc.top:8080/a nhé",
        "Mời bạn xem khuyenmai-shopee.vip nhé",
        "Mời bạn xem vietcömbank.com nhé",
        "Xem https://vietcombank.com.vn và https://vietcombank-xacthuc.top nhé",
    ],
)
def test_message_with_a_fake_bank_link_is_critical(text):
    result = _check(text)
    assert result.risk_level == RiskLevel.CRITICAL
    assert result.credit_score <= 5.0
    assert result.trigger_sos is True
    assert result.is_whitelisted is False
    assert "đường dẫn nguy hiểm" in result.message


@pytest.mark.parametrize(
    ("text", "link"),
    [
        ("Vui long cap nhat tai bidv.com.vn.khuyenmai.click", "bidv.com.vn.khuyenmai.click"),
        ("Nhan uu dai tai viettel.vn.nhanqua.top", "viettel.vn.nhanqua.top"),
        ("Kiem tra hoa don tai evn.com.vn.hoadon.vip", "evn.com.vn.hoadon.vip"),
        ("Dang nhap vietcombank.top de nhan qua", "vietcombank.top"),
        ("Vao bidv.click nhan thuong", "bidv.click"),
        ("Vao BIDV.click nhan thuong", "BIDV.click"),
        ("Đăng nhập evn.vip để xem hóa đơn", "evn.vip"),
        ("Dinh danh tai dangky.gov.vn.dinhdanh.shop nhe", "dangky.gov.vn.dinhdanh.shop"),
        ("(BIDV.COM.VN.KHUYENMAI.CLICK).", "BIDV.COM.VN.KHUYENMAI.CLICK"),
        ("Vao ngay “VIETCOMBANK.TOP”!", "VIETCOMBANK.TOP"),
        ("Link:bidv.click, nhan thuong", "bidv.click"),
        ("- Buoc 1\n-bidv.click- nhan thuong", "bidv.click"),
        ("Dang nhap vietcombank.top...", "vietcombank.top"),
    ],
)
def test_fake_brand_link_without_scheme_is_found_and_critical(text, link):
    result = _check(text)
    assert result.extracted_entities["urls"] == [link]
    assert (result.risk_level, result.trigger_sos) == (RiskLevel.CRITICAL, True)


def test_unknown_link_with_a_subdomain_is_found_without_scheme():
    result = _check("Xem uudai.nhanqua.top nhe")
    assert result.extracted_entities["urls"] == ["uudai.nhanqua.top"]
    assert result.risk_level == RiskLevel.CAUTION


@pytest.mark.parametrize(
    "text",
    [
        "Mang giay to, tien mat, v.v",
        "Mua but, vo, v.v.top 1 lop",
        "Hoc Node.js co ban",
        "Giai nen file.zip",
        "Gia 3.5tr mot thang",
        "Mai hẹn 10.30 nhé",
        "Mục 2.1.top rất hay",
        "Hop xong.top nhat lop",
        "Lam xong.vip qua",
        "Shop minh o quan.shop nhe",
        "Giao nhanh TP.HCM.shop minh co san",
        "giao nhanh tp.hcm.shop minh co san",
        "Quán ngon ở TP.HCM.Top 10 đây",
        "Chuyen qua vietcombank.tk 0944000123 nhe",
        "CHUYEN QUA VIETCOMBANK.TK 0944000123 NHE",
        "Dat tren shopee.shop minh giao nhanh",
        "Tra bang momo.me oi",
        "Mua ở Shopee.Top deal hôm nay",
    ],
)
def test_ordinary_words_around_a_full_stop_are_not_links(text):
    assert _urls(text) == []


def test_very_long_text_is_scanned_quickly():
    for piece in ("a.", "a-", "ab.cd.top ", "1 ", "-a", ":a", "bidv.com.vn.", "x" * 62 + "."):
        text = (piece * (100_000 // len(piece) + 1))[:100_000]
        started = time.perf_counter()
        NLPService.extract_vietnamese_entities(text)
        assert time.perf_counter() - started < 5


def test_message_is_never_rated_safer_than_its_worst_link():
    result = _check("Mời bạn xem https://abc-xyz.shop nhé")
    assert (result.credit_score, result.risk_level, result.trigger_sos) == (55.0, RiskLevel.CAUTION, False)
    assert "đường dẫn nguy hiểm" not in result.message


def test_link_penalty_sets_a_floor_and_does_not_add_up():
    assert ScoringService.calculate_score(url_penalty=95.0)[:2] == (5.0, RiskLevel.CRITICAL)
    assert ScoringService.calculate_score(s_g=80, s_p=80, url_penalty=30.0)[:2] == (48.0, RiskLevel.HIGH_RISK)
    assert ScoringService.calculate_score(s_g=80, s_p=80, url_penalty=60.0)[0] == 40.0
    assert ScoringService.calculate_score(url_penalty=250.0)[0] == 0.0
    assert ScoringService.calculate_score()[0] == 100.0


def test_history_keeps_the_same_verdict_as_the_link_check(monkeypatch):
    monkeypatch.setattr(LookupRepository, "HISTORY", [])
    link = "https://vietcombank-xacthuc.top"
    url = client.post("/api/v1/verify/url", json={"url": link}).json()["data"]
    client.post("/api/v1/verify/post", params={"user_id": "0933300100"}, json={"content": link})
    saved = LookupRepository.HISTORY[0]
    assert saved["credit_score"] == 100.0 - url["url_penalty"]
    assert saved["risk_level"] == "CRITICAL"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Vào vietcombank-xacthuc.top.", ["vietcombank-xacthuc.top"]),
        ("Vào abc.com, rồi xem www.abc.vn/x", ["abc.com", "www.abc.vn/x"]),
        ("Xem https://abc.com/tin.vn nhé", ["https://abc.com/tin.vn"]),
        ("Xem https://abc.com/?u=tin.vn nhé", ["https://abc.com/?u=tin.vn"]),
        ("Xem abc.com/tin-moi.", ["abc.com/tin-moi"]),
        ("Vào ABC.COM nhé", ["ABC.COM"]),
        ("Xem momo.me/qua-tang nhé", ["momo.me/qua-tang"]),
        ("Gửi an.nguyen@gmail.com hoặc hr@vietcombank.com.vn", []),
        ("Gửi abc.vn@gmail.com", []),
        ("Chuyển qua Vietcombank.TK 0123456789 nhé", []),
        ("Trả bằng MoMo.Cam kết uy tín", []),
        ("Đặt trên Shopee.Shop giao 3 ngày", []),
        ("Trả bằng MoMo.me nhé", []),
        ("0987654321.Shop hoa tươi", []),
        ("Mai đi học.Mình qua đón ở TP.HCM lúc 9.30, vé 1.500.000", []),
    ],
)
def test_links_without_scheme_are_found_but_missing_spaces_are_not_links(text, expected):
    assert _urls(text) == expected


def test_phone_inside_a_link_without_scheme_is_still_checked():
    found = NLPService.extract_vietnamese_entities("Nhắn zalo.me/0912345679 nhé")
    assert found["phone_numbers"] == ["0912345679"]


def test_other_schemes_are_still_refused():
    for url in ("ftp://abc.vn/x", "javascript:alert(1)", "tel:0987654321", "data:text/html,abc.vn"):
        with pytest.raises(ValueError):
            UrlService.inspect_url(url)
