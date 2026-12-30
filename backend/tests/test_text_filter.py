import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.schemas.verification import ProtectionMode, RiskLevel, VerifyPostRequest
from backend.app.services import text_filter_service as tf
from backend.app.services.nlp_service import NLPService
from backend.app.services.text_filter_service import TextFilterService, TextLevel, TextScamModel
from backend.app.services.verification_service import VerificationService

STRICT, RELAXED = ProtectionMode.STRICT, ProtectionMode.RELAXED
BOTH_MODES = pytest.mark.parametrize("mode", [STRICT, RELAXED])


def _assess(text: str, urls=(), official=False, mode=STRICT):
    return TextFilterService.assess(text, NLPService.classify_tactics(text)[0], urls, official, mode)


def _post(text: str, **fields):
    return VerificationService().verify_post(VerifyPostRequest(content=text, **fields))


def _fix_scores(monkeypatch, scam: float, **tactics: float):
    scores = {head: 0.0 for head in TextScamModel.HEADS} | {"SCAM": scam} | tactics
    monkeypatch.setattr(TextScamModel, "scores", lambda self, text: scores)


# (SCAM, URGENCY, DEPOSIT, COMMISSION, AUTHORITY), equal to the scikit-learn pipeline the file was exported from.
@pytest.mark.parametrize(
    "text, expected",
    [
        ("Mẹ chuyển cho con 2 triệu tiền ăn tháng này rồi nha, con xem nhận được chưa", (0.1966, 0.0022, 0.0071, 0.0464, 0.0012)),
        ("Ngân hàng này lãi suất tiết kiệm ổn, mình gửi 6 tháng thấy yên tâm", (0.0002, 0.0004, 0.0001, 0.0002, 0.0025)),
        ("Sim cua ban se bi khoa 2 chieu do chua chuan hoa thong tin, bam phim 1 de gap nhan vien", (0.9994, 0.9847, 0.0009, 0.0175, 0.9695)),
        ("Chúc mừng số thuê bao của bạn trúng xe SH, vui lòng nộp 2 triệu phí hồ sơ để nhận giải", (0.9996, 0.0744, 0.7548, 0.819, 0.926)),
        ("Tuyển người gõ văn bản tại nhà, 500k một ngày, đóng 200k phí giữ chỗ hoàn lại sau khi nhận việc", (0.9886, 0.0, 0.3266, 0.9656, 0.0303)),
        ("Tối nay ăn lẩu chia tiền nhé, mỗi đứa 150k, chuyển khoản cho Lan", (0.0427, 0.0002, 0.0031, 0.0461, 0.0001)),
    ],
)
def test_numpy_model_matches_the_trained_scikit_learn_pipeline(text, expected):
    assert tuple(TextScamModel.shared().scores(text).values()) == pytest.approx(expected, abs=0.0006)


@pytest.mark.parametrize("text", ["Alo", "Xem tại đây", "Vào xem https://abc-xyz.shop", "Bạn nhận được sách chưa", "Mời anh chị vào nhà chơi"])
def test_too_few_words_are_not_scored(text):
    assert set(TextScamModel.shared().scores(text).values()) == {0.0}


@BOTH_MODES
@pytest.mark.parametrize(
    "text, level",
    [
        ("Cọc giữ phòng ngay hôm nay", TextLevel.NOTICE),
        ("Việc nhẹ lương cao inbox em", TextLevel.NOTICE),
        ("Bạn nhận được sách chưa", TextLevel.NONE),
    ],
)
def test_keywords_decide_when_the_text_is_too_short_to_score(mode, text, level):
    assert _assess(text, mode=mode).level == level


def test_empty_text_scores_zero():
    assert set(TextScamModel.shared().scores("").values()) == {0.0}
    assert _assess("   ").level == TextLevel.NONE


def test_start_of_a_long_post_is_scored_too():
    scam = "Chúc mừng số thuê bao của bạn trúng xe SH, vui lòng nộp 2 triệu phí hồ sơ để nhận giải. " * 5
    filler = ("Hôm nay trời đẹp, cả nhà mình đi dạo công viên rồi về nấu cơm. " * 30)[: TextScamModel.WINDOW_CHARS]
    model = TextScamModel.shared()
    assert model.scores(filler)["SCAM"] < TextFilterService.THRESHOLDS[STRICT].notice
    assert model.scores(scam + filler)["SCAM"] >= TextFilterService.THRESHOLDS[RELAXED].clear


@pytest.mark.parametrize(
    "link",
    ["https://abc-xyz.shop", "abc-xyz.shop/nhan", "https://vietcombank.com.vn", "vietcombank.com.vn", "bit.ly/abc12", "zalo.me/g/abc12"],
)
def test_links_do_not_change_the_wording_score(link):
    model = TextScamModel.shared()
    text = "Mời bạn xem {} giúp mình trước buổi họp chiều nay nhé"
    plain = model.scores(" ".join(text.format("").split()))
    assert plain["SCAM"] > 0
    assert model.scores(text.format(link)) == plain
    assert _assess(text.format(link), (link,)).level == TextLevel.NONE


@pytest.mark.parametrize(
    "mode, probability, tactics, expected",
    [
        (STRICT, 0.39, [], TextLevel.NONE),
        (STRICT, 0.40, [], TextLevel.NOTICE),
        (STRICT, 0.59, [], TextLevel.NOTICE),
        (STRICT, 0.60, [], TextLevel.CLEAR),
        (STRICT, 0.04, ["DEPOSIT"], TextLevel.NONE),
        (STRICT, 0.05, ["DEPOSIT"], TextLevel.NOTICE),
        (STRICT, 0.39, ["DEPOSIT"], TextLevel.NOTICE),
        (STRICT, 0.40, ["DEPOSIT"], TextLevel.CLEAR),
        (STRICT, 0.05, ["DEPOSIT", "URGENCY"], TextLevel.CLEAR),
        (RELAXED, 0.69, [], TextLevel.NONE),
        (RELAXED, 0.70, [], TextLevel.NOTICE),
        (RELAXED, 0.84, [], TextLevel.NOTICE),
        (RELAXED, 0.85, [], TextLevel.CLEAR),
        (RELAXED, 0.29, ["DEPOSIT", "URGENCY"], TextLevel.NONE),
        (RELAXED, 0.30, ["DEPOSIT"], TextLevel.NOTICE),
        (RELAXED, 0.69, ["DEPOSIT"], TextLevel.NOTICE),
        (RELAXED, 0.70, ["DEPOSIT"], TextLevel.CLEAR),
    ],
)
def test_three_levels(monkeypatch, mode, probability, tactics, expected):
    _fix_scores(monkeypatch, probability)
    assert TextFilterService.assess("Chào bạn", tactics, mode=mode).level == expected


def test_relaxed_mode_never_warns_more_than_strict_mode(monkeypatch):
    for step in range(101):
        _fix_scores(monkeypatch, step / 100, DEPOSIT=0.9)
        for tactics in ([], ["URGENCY"], ["URGENCY", "AUTHORITY"]):
            strict, relaxed = (TextFilterService.assess("Chào bạn", tactics, mode=m).level for m in (STRICT, RELAXED))
            assert relaxed <= strict


@BOTH_MODES
@pytest.mark.parametrize(
    "text",
    ["Bác bật quyền trợ năng rồi chờ em xử lý hồ sơ", "Vào link dưới đây điền số thẻ và cccd để nhận quà"],
)
def test_dangerous_requests_are_high_risk_in_both_modes(monkeypatch, mode, text):
    _fix_scores(monkeypatch, 0.0)
    assert _post(text, protection_mode=mode).risk_level == RiskLevel.HIGH_RISK


@BOTH_MODES
def test_the_mode_does_not_touch_known_numbers_and_links(mode):
    known_number = _post("Gọi lại số 0987654321 giúp mình", protection_mode=mode)
    assert (known_number.risk_level, known_number.trigger_sos) == (RiskLevel.CRITICAL, True)
    bad_link = "Mời bạn xem https://vietcombank-xacthuc.top nhé"
    assert _post(bad_link, protection_mode=mode).risk_level == _post(bad_link).risk_level != RiskLevel.SAFE


def test_low_scores_are_explained_without_a_percentage(monkeypatch):
    _fix_scores(monkeypatch, 0.45)
    assert TextFilterService.assess("Chào bạn", []).reasons == ["Cách viết có vài nét giống tin lừa đảo"]
    _fix_scores(monkeypatch, 0.90)
    assert TextFilterService.assess("Chào bạn", []).reasons == ["Cách viết giống tin lừa đảo (90%)"]


@pytest.mark.parametrize(
    "path, body",
    [
        ("/api/v1/verify/post", {"content": "Chiều nay bên em gọi lại cho mình nhé"}),
        ("/api/v1/verify/entity", {"entity_type": "content_text", "value": "x", "content_text": "Chiều nay bên em gọi lại cho mình nhé"}),
    ],
)
def test_api_uses_strict_mode_unless_the_user_chose_relaxed(monkeypatch, path, body):
    _fix_scores(monkeypatch, 0.65)
    client = TestClient(app)

    def level(**extra):
        return client.post(path, json=body | extra).json()["data"]["risk_level"]

    assert level() == level(protection_mode="STRICT") == "HIGH_RISK"
    assert level(protection_mode="RELAXED") == "SAFE"
    assert client.post(path, json=body | {"protection_mode": "OFF"}).status_code == 422


@pytest.mark.parametrize(
    "scam, found, level, tactics",
    [
        (0.29, {"DEPOSIT": 0.9, "URGENCY": 0.9}, TextLevel.NONE, []),
        (0.30, {"DEPOSIT": 0.62}, TextLevel.NONE, []),
        (0.30, {"DEPOSIT": 0.63}, TextLevel.NOTICE, ["DEPOSIT"]),
        (0.30, {"DEPOSIT": 0.63, "URGENCY": 0.35}, TextLevel.CLEAR, ["URGENCY", "DEPOSIT"]),
    ],
)
def test_tactics_found_by_the_model_raise_the_level(monkeypatch, scam, found, level, tactics):
    _fix_scores(monkeypatch, scam, **found)
    verdict = TextFilterService.assess("Chào bạn", [])
    assert (verdict.level, verdict.tactics) == (level, tactics)
    assert len(verdict.reasons) == len(tactics)
    assert TextFilterService.assess("Chào bạn", [], mode=RELAXED).level == TextLevel.NONE


def test_a_real_job_post_is_not_flagged_for_mentioning_commission_or_insurance():
    text = (
        "Tuyển nhân viên kinh doanh toàn thời gian. Lương cứng 8 triệu cộng hoa hồng 5% doanh số, "
        "đóng bảo hiểm xã hội đầy đủ, làm việc tại văn phòng quận 7, phỏng vấn trực tiếp."
    )
    assert NLPService.classify_tactics(text)[0]
    result = _post(text)
    assert result.risk_level == RiskLevel.SAFE
    assert result.detected_tactics == []
    assert result.detected_patterns == []


@pytest.mark.parametrize(
    "text, urls, rule",
    [
        ("Anh đọc giúp em mã 6 số vừa gửi về máy nhé", (), TextFilterService.ASKS_CODE),
        ("Chi gui ma OTP qua cho em de em huy don", (), TextFilterService.ASKS_CODE),
        ("Cho mình xin mã xác nhận với", (), TextFilterService.ASKS_CODE),
        ("Nhập mật khẩu và mã OTP tại https://vi-du-la.top/xac-thuc", ("https://vi-du-la.top/xac-thuc",), TextFilterService.CODE_INTO_LINK),
        ("Vao link duoi day dien so the va cccd de nhan qua", (), TextFilterService.CODE_INTO_LINK),
        ("Bác bật quyền trợ năng rồi chờ em xử lý hồ sơ", (), TextFilterService.REMOTE_CONTROL),
        ("Co mo chia se man hinh de ben em ho tro", (), TextFilterService.REMOTE_CONTROL),
        ("Tải file apk này về cài rồi đăng nhập", (), TextFilterService.REMOTE_CONTROL),
        ("Chị cài ứng dụng theo đường link này giúp em", (), TextFilterService.APP_FROM_LINK),
    ],
)
def test_risky_requests_are_found_with_and_without_accents(text, urls, rule):
    assert rule in TextFilterService.risky_requests(text, urls)


@pytest.mark.parametrize(
    "text, urls",
    [
        ("Mã OTP của quý khách là 482913, có hiệu lực trong 5 phút. Không chia sẻ mã này cho bất kỳ ai", ()),
        ("Nhap ma OTP 3425 de xac thuc dang nhap. Chi tiet truy cap https://viettel.vn/app", ("https://viettel.vn/app",)),
        ("Ngân hàng không bao giờ yêu cầu khách hàng cung cấp mã OTP cho nhân viên", ()),
        ("Tuyệt đối không chia sẻ màn hình khi có người lạ gọi", ()),
        ("Đừng cài app theo đường link lạ nha mẹ", ()),
        ("Xin dung cung cap ma otp cho nhan vien nao", ()),
        ("Công an cảnh báo thủ đoạn giả danh cán bộ, yêu cầu cài ứng dụng qua đường link rồi nhập mã OTP", ()),
        ("May cai app nay dung cung duoc, ma hay bi thoat ra giua chung", ()),
        ("Tai app ngan hang moi thay giao dien dep hon", ()),
        ("Tại app này mà mình trễ giờ, link nhóm bị lỗi hoài", ()),
        ("Moi quy khach tai ung dung tren App Store hoac CH Play, xem them tai duong link kem theo", ()),
        ("Mời Quý khách tải ứng dụng My Brand tại https://vi-du-hang.vn", ("https://vi-du-hang.vn",)),
    ],
)
def test_ordinary_messages_do_not_trigger_risky_requests(text, urls):
    assert TextFilterService.risky_requests(text, urls) == []


def test_official_links_are_not_strange_links():
    text = "Quý khách nhập số căn cước tại https://dichvucong.gov.vn để tra cứu hồ sơ"
    urls = ("https://dichvucong.gov.vn",)
    assert TextFilterService.risky_requests(text, urls, official_urls_only=True) == []
    assert TextFilterService.CODE_INTO_LINK in TextFilterService.risky_requests(text, urls)


def test_asking_for_a_code_alone_is_only_a_notice(monkeypatch):
    _fix_scores(monkeypatch, 0.1)
    text = "Anh đọc giúp em mã 6 số vừa gửi về máy nhé"
    assert TextFilterService.assess(text, []).level == TextLevel.NOTICE
    assert TextFilterService.assess(text, ["URGENCY"]).level == TextLevel.CLEAR


def test_ordinary_messages_are_no_longer_flagged():
    for text in (
        "App ngân hàng hôm nay chậm quá, chuyển tiền cho mẹ mãi không được",
        "Anh ơi em nhận được tiền rồi, cảm ơn anh nhiều",
        "Mẹ chuyển cho con 2 triệu tiền ăn tháng này rồi nha, con xem nhận được chưa",
    ):
        result = _post(text)
        assert result.risk_level == RiskLevel.SAFE
        assert result.detected_patterns == []
        assert result.ml_category == "CLEAN"


def test_clear_scam_text_is_high_risk_with_a_reason_but_never_sos():
    result = _post("Chị cài giúp em ứng dụng VNeID mới theo đường link này rồi bật quyền trợ năng để em cập nhật hồ sơ")
    assert result.risk_level == RiskLevel.HIGH_RISK
    assert result.trigger_sos is False
    assert TextFilterService.REMOTE_CONTROL in result.message
    assert len(result.what_if_scenarios) >= 3


def test_text_alone_never_reaches_critical():
    result = _post(
        "Bộ công an có lệnh bắt, chuyển tiền ngay vào tài khoản tạm giữ, đọc mã OTP cho cán bộ, "
        "cài file apk và chia sẻ màn hình, việc nhẹ lương cao, đặt cọc giữ chỗ"
    )
    assert result.risk_level == RiskLevel.HIGH_RISK
    assert result.trigger_sos is False


def test_llm_is_not_called_for_clearly_ordinary_text(monkeypatch):
    seen = {}

    def fake(text, api_key="", use_ml=True, allow_llm=True):
        seen["allow_llm"] = allow_llm
        return 0.0, [], []

    monkeypatch.setattr(NLPService, "analyze_deep_with_gemini_fallback", staticmethod(fake))
    _fix_scores(monkeypatch, 0.05)
    _post("Chiều nay mình đi học nhóm ở thư viện")
    assert seen["allow_llm"] is False
    _fix_scores(monkeypatch, 0.30)
    _post("Chiều nay mình đi học nhóm ở thư viện")
    assert seen["allow_llm"] is True


def test_missing_model_file_falls_back_to_the_previous_behaviour(monkeypatch):
    monkeypatch.setattr(TextScamModel, "_instance", None)
    monkeypatch.setattr(TextScamModel, "_load_failed", False)
    monkeypatch.setattr(tf.TextScamModel.__init__, "__defaults__", (tf.MODEL_PATH.with_name("missing.npz"),))
    result = _post(
        "Hồ sơ vay tín chấp của anh đã duyệt nhưng lệnh chi trả đang bị đóng băng, "
        "vui lòng nộp khoản bảo lãnh kích hoạt ví để giải ngân trong chiều nay."
    )
    assert result.risk_level != RiskLevel.SAFE
    assert result.ml_category == "LOAN_DISBURSEMENT_SCAM"
