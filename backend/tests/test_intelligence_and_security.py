import pytest
from backend.app.services.url_service import UrlService


def test_url_homograph_and_typosquatting_detection():
    idn_accent = UrlService.inspect_url("https://vìetcombank.vn/login")
    assert idn_accent["is_malicious"] is True
    assert idn_accent["target_brand"] == "VIETCOMBANK"
    assert idn_accent["homograph_detected"] is True
    assert idn_accent["matched_technique"] == "IDN_HOMOGRAPH"

    punycode = UrlService.inspect_url("https://xn--vetcombank-u8a.vn")
    assert punycode["is_malicious"] is True
    assert punycode["target_brand"] == "VIETCOMBANK"
    assert punycode["homograph_detected"] is True

    cyrillic = UrlService.inspect_url("https://vietc\u043embank.com.vn")
    assert cyrillic["is_malicious"] is True
    assert cyrillic["target_brand"] == "VIETCOMBANK"
    assert cyrillic["homograph_detected"] is True

    digit_spoof = UrlService.inspect_url("https://vietc0mbank.vn/xac-thuc")
    assert digit_spoof["is_malicious"] is True
    assert digit_spoof["target_brand"] == "VIETCOMBANK"
    assert digit_spoof["homograph_detected"] is True

    digraph_spoof = UrlService.inspect_url("https://vietcornbank.vn")
    assert digraph_spoof["is_malicious"] is True
    assert digraph_spoof["target_brand"] == "VIETCOMBANK"

    typo = UrlService.inspect_url("https://vietocmbank.vn")
    assert typo["is_malicious"] is True
    assert typo["target_brand"] == "VIETCOMBANK"
    assert typo["matched_technique"] == "TYPOSQUATTING"
    assert typo["typosquat_distance"] == 1

    short_lookalike = UrlService.inspect_url("https://b1dv.vn")
    assert short_lookalike["is_malicious"] is True
    assert short_lookalike["target_brand"] == "BIDV"


def test_url_homograph_no_false_positives_on_clean_and_official_domains():
    for clean_url in (
        "https://vietcombank.com.vn",
        "https://digibank.vietcombank.com.vn/login",
        "https://tapas.com/menu",
        "https://macbook.com/pro",
        "https://wikipedia.org/wiki/Vietnam",
    ):
        res = UrlService.inspect_url(clean_url)
        assert res["is_malicious"] is False, f"Unexpected false positive on {clean_url}: {res}"


def test_real_carrier_sms_links_are_not_reported_as_scams():
    for official_url in (
        "https://km.vnptmoney.vn/uu-dai",
        "https://km.vtmoney.vn/sinh-trac-hoc",
        "https://vt.viettelpay.vn/dk2",
        "https://m.viettelstore.vn/iphone",
        "https://antuongviettel.tv360.vn",
        "https://vinaphone.vietlottsms.vn",
    ):
        assert UrlService.inspect_url(official_url)["is_malicious"] is False, official_url
        assert UrlService.is_whitelisted_domain(official_url.split("/")[2]) is True, official_url

    for app_link in ("https://viettelmoney.go.link/abc", "https://myviettel.go.link/abc", "https://mymobifone.page.link/abc"):
        assert UrlService.inspect_url(app_link)["is_malicious"] is False, app_link
        assert UrlService.is_whitelisted_domain(app_link.split("/")[2]) is False, app_link


def test_lookalikes_of_carrier_links_are_still_reported():
    for fake_url in (
        "https://viettelmoney-uudai.go.link/abc",
        "https://a.viettelmoney.go.link/abc",
        "https://viettelmoney.page.link/abc",
        "https://vnptmoney.vn.nhanqua.top",
        "https://km-vnptmoney.vn",
        "https://viettelpay.vn.xacthuc.click",
        "https://viettelmoney.go.link/vi.apk",
    ):
        assert UrlService.inspect_url(fake_url)["is_malicious"] is True, fake_url


def test_ml_text_classifier_catches_novel_paraphrased_scams_and_spares_clean_messages():
    from backend.app.schemas.verification import VerifyPostRequest
    from backend.app.services.ml_classifier_service import VietnameseScamMLClassifier
    from backend.app.services.verification_service import VerificationService

    paraphrased_loan_scam = (
        "Hồ sơ vay tín chấp của anh đã duyệt nhưng lệnh chi trả đang bị đóng băng, "
        "vui lòng nộp khoản bảo lãnh kích hoạt ví để giải ngân trong chiều nay."
    )
    ml_pred = VietnameseScamMLClassifier.predict(paraphrased_loan_scam)
    assert ml_pred["is_scam"] is True
    assert ml_pred["predicted_category"] == "LOAN_DISBURSEMENT_SCAM"
    assert ml_pred["scam_probability"] >= 0.65

    svc = VerificationService()
    post_res = svc.verify_post(VerifyPostRequest(content=paraphrased_loan_scam))
    assert post_res.ml_category == "LOAN_DISBURSEMENT_SCAM"
    assert post_res.penalties.psychology_penalty > 0
    assert any("ML:" in p for p in post_res.detected_patterns)

    clean_msg = (
        "Phòng Đào tạo thông báo sinh viên xem lịch thi cuối kỳ học kỳ một trên cổng thông tin chính thức của trường."
    )
    clean_pred = VietnameseScamMLClassifier.predict(clean_msg)
    assert clean_pred["is_scam"] is False
    assert clean_pred["predicted_category"] == "CLEAN"


def test_receipt_forensics_and_audio_voice_coercion_endpoints():
    from io import BytesIO
    import math
    import struct
    import wave
    from fastapi.testclient import TestClient
    from PIL import Image, PngImagePlugin
    from backend.app.main import app
    from backend.app.services.vision_service import VisionService

    client = TestClient(app)

    clean_img = Image.new("RGB", (420, 760), color=(248, 250, 252))
    clean_buf = BytesIO()
    clean_img.save(clean_buf, format="PNG")
    clean_bytes = clean_buf.getvalue()

    res_clean = client.post(
        "/api/v1/verify/receipt",
        files={"image": ("receipt_clean.png", clean_bytes, "image/png")},
    )
    assert res_clean.status_code == 200
    clean_data = res_clean.json()["data"]
    assert clean_data["verdict"] == "NO_TECHNICAL_ANOMALY_DETECTED"
    assert "biến động số dư" in clean_data["balance_check_warning"]

    edited_meta = PngImagePlugin.PngInfo()
    edited_meta.add_text("Software", "Adobe Photoshop 2025 / Canva Export")
    edited_buf = BytesIO()
    clean_img.save(edited_buf, format="PNG", pnginfo=edited_meta)
    edited_bytes = edited_buf.getvalue()

    res_edited = client.post(
        "/api/v1/verify/receipt",
        files={"image": ("receipt_edited.png", edited_bytes, "image/png")},
    )
    assert res_edited.status_code == 200
    edited_data = res_edited.json()["data"]
    assert edited_data["verdict"] in ("SUSPICIOUS_ANOMALY", "HIGH_RISK_FORGERY_OR_SCAM")
    assert "photoshop" in edited_data["metadata_signatures"]
    assert len(edited_data["anomalies"]) >= 1

    dup_check = VisionService.inspect_transfer_receipt(
        clean_bytes,
        known_scam_hashes=[clean_data["calculated_phash"]],
    )
    assert dup_check["is_duplicate_scam_image"] is True
    assert dup_check["verdict"] == "HIGH_RISK_FORGERY_OR_SCAM"
    assert "spectral_metrics" in dup_check
    assert "noise_metrics" in dup_check
    assert "ai_likelihood_score" in dup_check
    assert dup_check["c2pa_detected"] is False

    c2pa_meta = PngImagePlugin.PngInfo()
    c2pa_meta.add_text("Description", "c2pa urn:uuid:d8fec3d6 trainedAlgorithmicMedia")
    c2pa_buf = BytesIO()
    clean_img.save(c2pa_buf, format="PNG", pnginfo=c2pa_meta)
    c2pa_res = VisionService.inspect_transfer_receipt(c2pa_buf.getvalue(), known_scam_hashes=[])
    assert c2pa_res["c2pa_detected"] is True
    assert c2pa_res["ai_likelihood_score"] >= 35.0
    assert any("C2PA" in a for a in c2pa_res["anomalies"])

    sem_issues = VisionService.check_receipt_semantic_consistency(
        "Ngày 31/02/2026 Số dư trước: 5.000.000 Số tiền: 1.000.000 Số dư sau: 9.000.000 bill fake"
    )
    assert any("không tồn tại" in i for i in sem_issues)
    assert any("không khớp phép tính" in i for i in sem_issues)
    assert any("bill fake" in i for i in sem_issues)

    wav_buf = BytesIO()
    framerate = 16000
    with wave.open(wav_buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(framerate)
        tone = [int(6000 * math.sin(2.0 * math.pi * 220.0 * i / framerate)) for i in range(framerate)]
        wf.writeframes(struct.pack(f"<{len(tone)}h", *tone))
    wav_bytes = wav_buf.getvalue()

    res_audio = client.post(
        "/api/v1/verify/audio",
        files={"audio": ("call_note.wav", wav_bytes, "audio/wav")},
        data={
            "transcript_text": (
                "Tôi là cán bộ Công an điều tra, ông có lệnh bắt tạm giam liên quan đường dây rửa tiền, "
                "yêu cầu vào phòng kín không được tiết lộ cho ai và chuyển tiền vào tài khoản tạm giữ."
            ),
            "is_realtime_call": "true",
        },
    )
    assert res_audio.status_code == 200
    audio_data = res_audio.json()["data"]
    assert audio_data["immediate_hangup_alert"] is True
    assert audio_data["synthetic_voice_suspected"] is True
    assert "AUTHORITY" in audio_data["verification"]["detected_tactics"]
    assert audio_data["verification"]["risk_level"] in ("CAUTION", "HIGH_RISK", "CRITICAL")


def test_reporter_reputation_anti_poisoning_and_auto_dispute_verification():
    from io import BytesIO
    from fastapi.testclient import TestClient
    from PIL import Image
    from backend.app.main import app

    client = TestClient(app)

    img = Image.new("RGB", (300, 300), color=(110, 140, 190))
    buf = BytesIO()
    img.save(buf, format="PNG")
    img_bytes = buf.getvalue()

    poison_res = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "domain",
            "entity_value": "https://vietcombank.com.vn/ibanking",
            "incident_type": "PHISHING",
            "description": "Trang web ngân hàng chính thống nhưng bị đối thủ báo cáo phá hoại",
            "reporter_id": "bad_actor_01",
        },
        files={"evidence_image": ("shot.png", img_bytes, "image/png")},
    )
    assert poison_res.status_code == 201
    p_data = poison_res.json()["data"]
    assert p_data["spam_flagged"] is True
    assert p_data["review_queue"] == "QUARANTINE_SPAM_REVIEW"
    assert any("OFFICIAL_WHITELIST_TARGET" in r for r in p_data["spam_reasons"])

    auto_dsp = client.post(
        "/api/v1/disputes/submit",
        json={
            "report_id": p_data["report_id"],
            "applicant_name": "Ngân hàng TMCP Ngoại thương Việt Nam",
            "applicant_phone": "0912345678",
            "citizen_id": "079200012345",
            "reason": "Tên miền chính thức thuộc danh mục ngân hàng đã xác thực trên hệ thống",
            "citizen_id_front_url": "https://storage.smartguard.vn/kyc/vcb_front.jpg",
            "citizen_id_back_url": "https://storage.smartguard.vn/kyc/vcb_back.jpg",
        },
    )
    assert auto_dsp.status_code == 201
    dsp_data = auto_dsp.json()["data"]
    assert dsp_data["status"] == "ACCEPTED"
    assert dsp_data["auto_verification"]["auto_accepted"] is True

    rep_prof = client.get("/api/v1/reports/reputation/bad_actor_01").json()["data"]
    assert rep_prof["reputation_score"] < 30.0
    assert rep_prof["stats"]["spam_flagged"] >= 1
    assert rep_prof["stats"]["disputed"] >= 1


def test_threat_feed_deduplication_whitelist_protection_and_brand_classification():
    import json
    from backend.app.services.threat_feed_service import ThreatFeedSyncService

    fake_feeds = {
        "https://openphish.com/feed.txt": "\n".join([
            "https://vietc0mbank-login.xyz/auth",
            "https://vietcombank.com.vn/clean-must-skip",
            "http://192.168.1.10/login",
            "https://macbook-store-promo.org/deal",
        ]),
        "https://raw.githubusercontent.com/stamparm/blackbook/master/blackbook.txt": "\n".join([
            "https://vietc0mbank-login.xyz/duplicate",
            "http://malware-apk-dichvucong.top/vneid.apk",
        ]),
        "https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt": json.dumps([
            {"url": "https://vìetcombank.vn/xac-minh"},
            {"url": "https://chinhphu.vn"},
        ]),
    }

    summary = ThreatFeedSyncService.run_sync(
        limit_per_source=50,
        dry_run=True,
        fetcher=lambda url: fake_feeds[url],
    )
    assert summary["unique_domains_prepared"] == 4
    samples = set(summary["sample_domains"])
    assert "vietcombank.com.vn" not in samples
    assert "chinhphu.vn" not in samples
    assert "vietc0mbank-login.xyz" in samples
    assert "xn--vetcombank-87a.vn" in samples

    t_mac, b_mac = ThreatFeedSyncService.classify_domain_record(
        "macbook-store-promo.org", "https://macbook-store-promo.org/deal", "PHISHING"
    )
    assert b_mac is None
    assert t_mac == "PHISHING"

    t_vcb, b_vcb = ThreatFeedSyncService.classify_domain_record(
        "vietc0mbank-login.xyz", "https://vietc0mbank-login.xyz/auth", "PHISHING"
    )
    assert t_vcb == "FAKE_BANK"
    assert b_vcb == "VIETCOMBANK"


def test_hot_cache_sub100ms_fast_path_async_job_queue_and_pooler_detection():
    import time
    from fastapi.testclient import TestClient
    from backend.app.core.runtime_infra import HotLookupCache, PgConnectionPool
    from backend.app.main import app

    client = TestClient(app)

    assert PgConnectionPool._is_pooler_dsn("postgresql://postgres.ref:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres") is True
    assert PgConnectionPool._is_pooler_dsn("postgresql://postgres:pw@db.supabase.co:5432/postgres") is False

    HotLookupCache.set("bench:phone", [100.0, 1, "Cached scam phone"], ttl_sec=60)
    t0 = time.perf_counter()
    hit, val = HotLookupCache.get("bench:phone")
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    assert hit is True
    assert val[0] == 100.0
    assert elapsed_ms < 5.0
    HotLookupCache.invalidate("bench:phone")
    hit_after, _ = HotLookupCache.get("bench:phone")
    assert hit_after is False

    t_call = time.perf_counter()
    fast_res = client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "0909111222", "channel": "MOBILE"},
    )
    call_ms = (time.perf_counter() - t_call) * 1000.0
    assert fast_res.status_code == 200
    assert call_ms < 100.0

    job_res = client.post(
        "/api/v1/verify/jobs",
        json={"task_type": "url", "url": "https://vietc0mbank.vn/login"},
    )
    assert job_res.status_code == 202
    job_id = job_res.json()["data"]["job_id"]

    poll_res = client.get(f"/api/v1/verify/jobs/{job_id}")
    assert poll_res.status_code == 200
    poll_data = poll_res.json()["data"]
    assert poll_data["status"] == "COMPLETED"
    assert poll_data["result"]["is_malicious"] is True
    assert poll_data["result"]["target_brand"] == "VIETCOMBANK"

    metrics_res = client.get("/api/v1/admin/infra/metrics")
    assert metrics_res.status_code == 200
    m_data = metrics_res.json()["data"]
    assert "hot_cache" in m_data and "pg_pool" in m_data and "async_queue" in m_data


def test_enterprise_security_headers_rate_limiter_jwt_sos_binding_and_pii_redaction():
    import base64
    import json
    import pytest
    from fastapi.testclient import TestClient
    from backend.app.core.config import Settings
    from backend.app.core.runtime_infra import RateLimitGuard
    from backend.app.core.security import create_access_token, decode_access_token
    from backend.app.main import app
    from backend.app.services.url_service import UrlService

    client = TestClient(app)

    health_res = client.get("/health")
    assert health_res.headers["X-Content-Type-Options"] == "nosniff"
    assert health_res.headers["X-Frame-Options"] == "DENY"
    assert health_res.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert health_res.headers["Cross-Origin-Opener-Policy"] == "same-origin"

    none_hdr = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).decode().rstrip("=")
    fake_pld = base64.urlsafe_b64encode(json.dumps({"sub": "1", "role": "admin", "exp": 9999999999}).encode()).decode().rstrip("=")
    assert decode_access_token(f"{none_hdr}.{fake_pld}.") is None

    prod_cfg = Settings(
        APP_ENV="production",
        SECRET_KEY="super_secret_temporary_key_replace_in_prod_123456789",
        DATABASE_URL="postgresql://u:real_prod_pw_998877@host/db",
    )
    assert prod_cfg.EFFECTIVE_SECRET_KEY != "super_secret_temporary_key_replace_in_prod_123456789"
    assert len(prod_cfg.EFFECTIVE_SECRET_KEY) == 64

    RateLimitGuard.reset()
    for i in range(20):
        ok, _, _ = RateLimitGuard.check_request("203.0.113.55", "POST", "/api/v1/auth/login", force_enable=True, now_ts=1000.0 + i)
        assert ok is True
    blocked, limit, retry_after = RateLimitGuard.check_request(
        "203.0.113.55", "POST", "/api/v1/auth/login", force_enable=True, now_ts=1021.0
    )
    assert blocked is False
    assert limit == 20
    assert retry_after >= 1
    RateLimitGuard.reset()

    user_token = create_access_token({"sub": "u1", "phone": "0912345678", "role": "user"})
    hijack_sos = client.post(
        "/api/v1/sos/register-device",
        json={"user_phone": "0988777666", "fcm_token": "valid_token_12345", "device_state": "ONLINE"},
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert hijack_sos.status_code == 403
    assert hijack_sos.json()["detail"]["code"] == "SOS_IDENTITY_MISMATCH"

    with pytest.raises(ValueError):
        UrlService.inspect_url("javascript:alert(1)")
    with pytest.raises(ValueError):
        UrlService.inspect_url("https://vietcombank.com.vn@evil-phishing.xyz/login")

    ssrf_dispute = client.post(
        "/api/v1/disputes/submit",
        json={
            "report_id": "non_existent",
            "applicant_name": "Nguyen Van A",
            "applicant_phone": "0912345678",
            "citizen_id": "079200012345",
            "reason": "Kiểm tra chặn đường dẫn nội bộ SSRF",
            "citizen_id_front_url": "https://169.254.169.254/latest/meta-data/",
            "citizen_id_back_url": "https://storage.smartguard.vn/kyc/back.jpg",
        },
    )
    assert ssrf_dispute.status_code == 400
    assert ssrf_dispute.json()["detail"]["code"] == "UNSAFE_DOCUMENT_URL"

    pub_disputes = client.get("/api/v1/disputes").json()["data"]
    if pub_disputes:
        assert pub_disputes[0]["citizen_id_front_url"] == "[REDACTED_ADMIN_ONLY]"
        assert "****" in pub_disputes[0]["applicant_phone"]

    admin_token = create_access_token({"sub": "adm", "phone": "0900000001", "role": "admin"})
    adm_disputes = client.get("/api/v1/disputes", headers={"Authorization": f"Bearer {admin_token}"}).json()["data"]
    if adm_disputes:
        assert adm_disputes[0]["citizen_id_front_url"].startswith("https://")


def test_generalized_scam_families_beyond_seed_examples():
    from io import BytesIO
    from PIL import Image
    from backend.app.services.audio_service import AudioService
    from backend.app.services.ml_classifier_service import VietnameseScamMLClassifier
    from backend.app.services.url_service import UrlService
    from backend.app.services.vision_service import VisionService

    apk_drop = UrlService.inspect_url("https://cong-ho-tro-247.cfd/tai-ve/eTaxMobile_Update.apk")
    assert apk_drop["is_malicious"] is True
    assert apk_drop["threat_type"] == "MALWARE_APK_DROP"

    lure_slug = UrlService.inspect_url("https://trung-tam-cskh.online/huy-hoi-vien/xac-nhan")
    assert lure_slug["is_malicious"] is True
    assert lure_slug["matched_technique"] == "PHISHING_LURE_SLUG"

    for spoof_url, expected_brand in (
        ("https://m0mo.vn/nhan-qua", "MOMO"),
        ("https://v1ettelpost.vn/buu-pham", "VIETTELPOST"),
        ("https://thued1entu.vn/hoan-thue", "THUEDIENTU"),
        ("https://baohiemxah0i.vn/vssid", "BHXH"),
    ):
        res = UrlService.inspect_url(spoof_url)
        assert res["is_malicious"] is True
        assert res["target_brand"] == expected_brand

    for clean_word_domain in (
        "https://promotion.com/deals",
        "https://cupcake.com/menu",
        "https://viettelpost.com.vn/tra-cuu",
        "https://baohiemxahoi.gov.vn",
    ):
        assert UrlService.inspect_url(clean_word_domain)["is_malicious"] is False

    crypto_tax = VietnameseScamMLClassifier.predict(
        "Tài khoản sàn đầu tư ngoại hối của anh đã có lãi lớn, vui lòng nộp 15% thuế thu nhập để mở cổng rút tiền về ngân hàng."
    )
    assert crypto_tax["is_scam"] is True
    assert crypto_tax["predicted_category"] == "INVESTMENT_CRYPTO_RECOVERY"

    customs_gift = VietnameseScamMLClassifier.predict(
        "Nhân viên hải quan sân bay thông báo thùng quà từ Mỹ gửi về cho chị bị tạm giữ, yêu cầu đóng phí thông quan để nhận hàng."
    )
    assert customs_gift["is_scam"] is True
    assert customs_gift["predicted_category"] == "ROMANCE_CUSTOMS_GIFT"

    apk_remote = VietnameseScamMLClassifier.predict(
        "Cán bộ thuế hướng dẫn anh tải tệp chấm apk qua đường dẫn riêng và bật quyền trợ năng kèm chia sẻ màn hình để đồng bộ hồ sơ."
    )
    assert apk_remote["is_scam"] is True
    assert apk_remote["predicted_category"] == "MALWARE_APK_REMOTE_CONTROL"

    shipper_sub = VietnameseScamMLClassifier.predict(
        "Chị ơi em gửi nhầm số tài khoản đăng ký thẻ hội viên shipper, không bấm link hủy ngay là mỗi tháng tự động trừ 3 triệu rưỡi."
    )
    assert shipper_sub["is_scam"] is True
    assert shipper_sub["predicted_category"] == "SHIPPER_SUBSCRIPTION_REFUND"

    apk_call = AudioService.analyze_audio_or_stream(
        transcript_text="Anh mở trình duyệt tải file chấm apk bên em gửi rồi cấp quyền trợ năng và bật chia sẻ màn hình nhé.",
        is_realtime_call=True,
    )
    assert apk_call["immediate_hangup_alert"] is True
    assert "CREDENTIAL_OR_DEVICE_HIJACK" in apk_call["coercion_families"]

    sim_call = AudioService.analyze_audio_or_stream(
        transcript_text="Thuê bao của bà sắp bị khóa sim hai chiều do liên đới chuyên án, yêu cầu ở một mình không báo cho người nhà.",
        is_realtime_call=True,
    )
    assert sim_call["immediate_hangup_alert"] is True
    assert len(sim_call["coercion_families"]) >= 2

    img = Image.new("RGB", (450, 800), color=(250, 250, 252))
    buf = BytesIO()
    img.save(buf, format="PNG")
    forged_bill = VisionService.inspect_transfer_receipt(
        buf.getvalue(),
        known_scam_hashes=[],
        caption_text="Chuyển tiền thành công 50.000.000 VND - Bằng chữ: Năm trăm nghìn đồng - Lúc 25:40 ngày 31/02/2026 - Tạm giữ chờ phí giải ngân",
    )
    assert forged_bill["verdict"] == "HIGH_RISK_FORGERY_OR_SCAM"
    assert len(forged_bill["anomalies"]) >= 3









@pytest.mark.parametrize(
    "transcript,expected_family",
    [
        ("Tôi là cán bộ công an, anh tải ứng dụng hỗ trợ qua đường link này, bật quyền trợ năng và chia sẻ màn hình, không được nói với ai", "CREDENTIAL_OR_DEVICE_HIJACK"),
        ("Toi la can bo cong an, anh bat quyen tro nang va chia se man hinh, khong duoc noi voi ai", "SECRECY_ISOLATION"),
        ("Chị liên quan đến đường dây rửa tiền, chuyển toàn bộ tiền vào tài khoản của cơ quan để đối chiếu", "COERCED_FUND_MOVEMENT"),
        ("Em bên ngân hàng, chị đọc giúp em mã xác nhận vừa gửi về điện thoại", "CREDENTIAL_OR_DEVICE_HIJACK"),
        ("Anh cài anydesk giúp em để cập nhật căn cước, đừng cúp máy nhé", "CREDENTIAL_OR_DEVICE_HIJACK"),
        ("Con anh bị tai nạn đang cấp cứu, anh chuyển ngay tiền mổ", "EMERGENCY_OR_KIDNAP_PANIC"),
    ],
)
def test_vishing_coercion_handles_paraphrase_and_missing_diacritics(transcript, expected_family):
    from backend.app.services.audio_service import AudioService

    assert expected_family in AudioService.evaluate_vishing_coercion(transcript)


@pytest.mark.parametrize(
    "transcript",
    [
        "Chị ơi em shipper, chị chuyển khoản phí ship 30 nghìn nhé",
        "Ngân hàng không bao giờ yêu cầu khách hàng cung cấp mật khẩu",
        "Anh nhớ cài ứng dụng ngân hàng mới để chuyển tiền tiện hơn",
        "Mẹ ơi con về muộn, con đang ở công ty họp",
    ],
)
def test_vishing_coercion_spares_benign_and_warning_calls(transcript):
    from backend.app.services.audio_service import AudioService

    assert AudioService.evaluate_vishing_coercion(transcript) == []


@pytest.mark.parametrize(
    "text,expected_category",
    [
        ("Bạn ơi ra nhà văn hóa sinh viên gặp mentor định hướng, ngành này dễ thất nghiệp, phải mua gói khởi nghiệp ôm hàng mới đổi đời", "MLM_SELF_IMPROVEMENT_SCAM"),
        ("Mời phỏng vấn online qua Telegram, vui lòng tải file .apk để test năng lực và chuyển phí giữ chỗ đồng phục trước khi nhận việc", "FAKE_RECRUITMENT_FEE_SCAM"),
        ("App vay tiền nhanh chỉ cần CCCD duyệt 5 phút, yêu cầu cấp quyền danh bạ và ảnh, kỳ hạn 7 ngày, trễ hạn ghép ảnh bôi nhọ người thân", "LOAN_SHARK_BLACK_CREDIT"),
        ("Nhóm đọc lệnh Crypto Telegram bao lỗ, cam kết x2 tài khoản sau một tuần rủi ro bằng 0", "INVESTMENT_CRYPTO_RECOVERY"),
        ("Quen nhau qua app hẹn hò, anh đang đầu tư kênh tài chính để lo cho tương lai hai đứa, em tự mở tài khoản nạp tiền theo nhé", "ROMANCE_CUSTOMS_GIFT"),
        ("Tuyển CTV làm tại nhà giật đơn hàng hoàn tiền, báo sai cú pháp đóng băng tài khoản bắt nạp thêm để rút", "TASK_COMMISSION_SCAM"),
    ],
)
def test_expanded_vietnamese_scam_scenarios(text, expected_category):
    from backend.app.services.ml_classifier_service import VietnameseScamMLClassifier

    result = VietnameseScamMLClassifier.predict(text)
    assert result["is_scam"] is True
    assert result["predicted_category"] == expected_category


@pytest.mark.parametrize(
    "text",
    [
        "Sáng mai 6 giờ câu lạc bộ chạy bộ tập trung tại sân trường anh em mang nước uống nhé",
        "Mình vừa đọc xong cuốn Dạy con làm giàu thấy góc nhìn quản lý tài chính khá hay",
        "Phòng nhân sự gửi thư mời phỏng vấn qua email công ty, ứng viên không đóng bất kỳ khoản phí nào",
        "Ngân hàng thông báo gói vay mua nhà có hợp đồng minh bạch và lịch trả góp rõ ràng",
        "Cuối tuần này hai đứa mình đi xem phim rồi ăn tối ở quán gần công viên nhé",
    ],
)
def test_expanded_scam_scenarios_spare_clean_student_and_hiring_messages(text):
    from backend.app.services.ml_classifier_service import VietnameseScamMLClassifier

    result = VietnameseScamMLClassifier.predict(text)
    assert result["is_scam"] is False


def test_whitelist_vs_unverified_and_google_oauth_flow(monkeypatch):
    from fastapi.testclient import TestClient
    from backend.app.main import app
    from backend.app.api.v1.endpoints import auth as auth_ep

    client = TestClient(app)

    unverified_res = client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "0365862273"},
    )
    assert unverified_res.status_code == 200
    u_data = unverified_res.json()["data"]
    assert u_data["is_whitelisted"] is False
    assert "Chưa có dữ liệu" in u_data["message"]

    official_res = client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "1900545413"},
    )
    assert official_res.status_code == 200
    o_data = official_res.json()["data"]
    assert o_data["is_whitelisted"] is True
    assert "Vietcombank" in o_data["message"]

    monkeypatch.setattr(
        auth_ep,
        "verify_google_id_token",
        lambda cred: {
            "iss": "https://accounts.google.com",
            "sub": "google_uid_998877",
            "email": "student.smartguard@gmail.com",
            "email_verified": "true",
            "name": "Sinh Viên SmartGuard",
        },
    )
    g_res = client.post("/api/v1/auth/google", json={"credential": "x" * 32})
    assert g_res.status_code == 200
    g_data = g_res.json()["data"]
    assert g_data["access_token"]
    assert g_data["user"]["email"] == "student.smartguard@gmail.com"
    assert g_data["user"]["phone"].startswith("gg_")
