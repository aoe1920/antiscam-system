from datetime import datetime, timedelta, timezone
from io import BytesIO
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.main import app
from backend.app.models import ALL_TABLES
from backend.app.services.nlp_service import (
    GeminiWhatIf,
    TransformerTacticClassifier,
)
from backend.app.services.vision_service import VisionService
from backend.tests.photos import id_photos

client = TestClient(app)


def _png_bytes(color=(180, 40, 60)) -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (24, 24), color=color)
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_orm_nineteen_tables_match_pa03():
    table_names = {cls.__tablename__ for cls in ALL_TABLES}
    assert len(ALL_TABLES) == 19
    assert {"users", "scam_reports", "disputes", "area_alerts", "social_profiles", "malicious_domains"} <= table_names


def test_tc02_tc33_suspend_and_ban_user_blocks_login_with_audit_log():
    phone = "0933445566"
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Lê Văn Rác", "phone": phone, "password": "Password123@"},
    )
    until = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
    res_lock = client.post(
        f"/api/v1/admin/users/{phone}/status",
        json={"status": "suspended", "suspended_until": until, "reason": "Spam báo cáo giả"},
    )
    assert res_lock.status_code == 200
    assert res_lock.json()["data"]["status"] == "suspended"

    res_login = client.post("/api/v1/auth/login", json={"phone": phone, "password": "Password123@"})
    assert res_login.status_code == 403

    logs = client.get("/api/v1/admin/audit-logs").json()["data"]
    assert any(log["action"] == "UPDATE_USER_STATUS" for log in logs)


def test_tc03_tc04_tc11_guardian_bidirectional_constraints_and_offline_fcm():
    self_res = client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0911222333", "guardian_phone": "0911222333", "relationship": "Bản thân"},
    )
    assert self_res.status_code == 400

    ok_res = client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0911222333", "guardian_phone": "0944555666", "relationship": "Con gái"},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["data"]["is_confirmed"] is False

    dup_res = client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0911222333", "guardian_phone": "0944555666", "relationship": "Con gái"},
    )
    assert dup_res.status_code == 400

    conf_res = client.post(
        "/api/v1/sos/confirm-guardian",
        json={"user_phone": "0911222333", "guardian_phone": "0944555666"},
    )
    assert conf_res.status_code == 200
    assert conf_res.json()["data"]["is_confirmed"] is True

    client.post(
        "/api/v1/sos/register-device",
        json={"user_phone": "0944555666", "fcm_token": "fcm_offline_tok", "device_state": "OFFLINE"},
    )
    sos_res = client.post(
        "/api/v1/sos/trigger",
        json={"user_id": "0911222333", "suspicious_entity": "0987654321", "credit_score": 12.0},
    )
    assert sos_res.status_code == 200
    assert sos_res.json()["deliveries"][0]["delivery_status"] == "PENDING"


def test_fcm_dispatch_uses_data_only_high_priority_android_payload(monkeypatch):
    from backend.app.services import fcm_service
    from backend.app.services.fcm_service import FcmAdapter

    FcmAdapter.register_device("0977888999", "real_device_fcm_token_abc", "ONLINE")
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    monkeypatch.setattr(FcmAdapter, "get_firebase_app", classmethod(lambda cls: object()))
    monkeypatch.setattr(
        FcmAdapter,
        "get_registered_devices",
        classmethod(lambda cls, phone: [{"user_phone": phone, "fcm_token": "real_device_fcm_token_abc", "device_state": "ONLINE"}]),
    )

    captured = {}

    def fake_send(msg, app=None):
        captured["msg"] = msg
        return "projects/smartguard-518821/messages/12345"

    monkeypatch.setattr(fcm_service.messaging, "send", fake_send)
    deliveries = FcmAdapter.dispatch_sos(
        alert_id="sos_test01",
        guardians=[{"guardian_phone": "0977888999", "is_confirmed": True, "can_receive_sos": True}],
        payload={"user_id": "0911222333", "suspicious_entity": "0987654321", "credit_score": 10.0},
    )
    assert deliveries[0]["delivery_status"] == "SENT"
    assert "HTTP v1" in deliveries[0]["note"]
    sent_msg = captured["msg"]
    assert sent_msg.notification is None
    assert sent_msg.android is not None and sent_msg.android.priority == "high"
    assert "0911222333" in sent_msg.data["message"]
    assert sent_msg.data["suspicious_entity"] == "0987654321"


def test_sos_recovers_guardians_and_devices_from_pg_store_after_ram_wipe(monkeypatch):
    from backend.app.api.v1.endpoints.sos import GUARDIAN_LINKS
    from backend.app.core.pg_store import SupabasePgStore
    from backend.app.services.fcm_service import FcmAdapter

    GUARDIAN_LINKS.clear()
    FcmAdapter.DEVICE_REGISTRY.clear()

    saved_alerts = []
    monkeypatch.setattr(
        SupabasePgStore,
        "list_family_guardians",
        classmethod(
            lambda cls, phone: [
                {
                    "guardian_phone": "0966111222",
                    "relationship": "Con trai",
                    "is_confirmed": True,
                    "can_receive_sos": True,
                    "created_at": "2026-12-17T00:00:00+00:00",
                }
            ]
            if phone == "0955000111"
            else []
        ),
    )
    monkeypatch.setattr(
        SupabasePgStore,
        "list_user_devices",
        classmethod(
            lambda cls, phone: [
                {
                    "user_phone": "0966111222",
                    "fcm_token": "fcm_persisted_offline_tok",
                    "device_state": "OFFLINE",
                    "updated_at": "2026-12-17T00:00:00+00:00",
                }
            ]
            if phone == "0966111222"
            else []
        ),
    )
    monkeypatch.setattr(
        SupabasePgStore,
        "insert_sos_alert",
        classmethod(lambda cls, **kwargs: saved_alerts.append(kwargs)),
    )

    dup = client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0955000111", "guardian_phone": "0966111222", "relationship": "Con trai"},
    )
    assert dup.status_code == 400

    from backend.app.core.security import create_access_token

    res = client.post(
        "/api/v1/sos/trigger",
        json={"user_id": "0955000111", "suspicious_entity": "0987654321", "credit_score": 8.0},
        headers={"Authorization": f"Bearer {create_access_token({'sub': 'u-0955000111', 'phone': '0955000111', 'role': 'user'})}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["deliveries"]) == 1
    assert body["deliveries"][0]["guardian_phone"] == "0966111222"
    assert body["deliveries"][0]["delivery_status"] == "PENDING"
    assert len(saved_alerts) == 1


def test_tc14_qr_image_rejects_non_qr_and_corrupted_upload():
    bad_bytes = client.post(
        "/api/v1/verify/qr-image",
        files={"image": ("corrupt.png", b"corrupted-binary", "image/png")},
    )
    assert bad_bytes.status_code == 400

    blank_png = client.post(
        "/api/v1/verify/qr-image",
        files={"image": ("blank.png", _png_bytes(), "image/png")},
    )
    assert blank_png.status_code == 400


def test_tc15_tc16_url_inspection_and_safe_browsing_fallback():
    fake = client.post("/api/v1/verify/url", json={"url": "https://vietcombank-verify-login.com/auth"})
    assert fake.status_code == 200
    assert fake.json()["data"]["is_malicious"] is True
    assert fake.json()["data"]["threat_type"] == "FAKE_BANK"

    fallback = client.post(
        "/api/v1/verify/url",
        json={"url": "https://bidv-ibanking-check.vn", "simulate_external_failure": True},
    )
    assert fallback.status_code == 200
    data = fallback.json()["data"]
    assert data["is_malicious"] is True
    assert data["is_partial_result"] is True


def test_url_whitelist_prevents_false_positives_and_blocks_spoofed_subdomains():
    clean_urls = [
        "https://vietcombank.com.vn",
        "https://vcbdigibank.vietcombank.com.vn/login",
        "https://img.vietqr.io/image/970422-1029384756-compact2.png",
        "https://dichvucong.gov.vn/p/home/dvc-trang-chu.html",
        "https://vneid.gov.vn",
        "https://shopee.vn/flash_sale",
        "https://portal.hcmus.edu.vn",
        "https://www.facebook.com",
        "https://macbook-store-review.com",
    ]
    for clean_url in clean_urls:
        res = client.post("/api/v1/verify/url", json={"url": clean_url})
        assert res.status_code == 200
        body = res.json()["data"]
        assert body["is_malicious"] is False, clean_url
        assert body["url_penalty"] == 0.0, clean_url

    spoofed_urls = [
        ("https://vietcombank.com.vn.verify-auth.xyz/login", "FAKE_BANK"),
        ("https://vietcombank-com-vn.com/otp", "FAKE_BANK"),
        ("https://acb-ibanking-otp.net", "FAKE_BANK"),
        ("https://vcb-digibank-check.com", "FAKE_BANK"),
        ("https://shopee.vn-nhanqua.top", "SCAM_ECOMMERCE"),
        ("https://vneid-capnhat-cccd.com", "PHISHING"),
        ("https://dichvucong-hoanthue.org", "PHISHING"),
    ]
    for spoofed_url, expected_threat in spoofed_urls:
        res = client.post("/api/v1/verify/url", json={"url": spoofed_url})
        assert res.status_code == 200
        body = res.json()["data"]
        assert body["is_malicious"] is True, spoofed_url
        assert body["threat_type"] == expected_threat, spoofed_url
        assert body["url_penalty"] >= 95.0, spoofed_url


def test_tc17_phash_exact_boundary_10_vs_11_bits():
    base_hash = "0000000000000000"
    hash_d10 = f"{(1 << 10) - 1:016x}"
    hash_d11 = f"{(1 << 11) - 1:016x}"

    pen10, dist10, match10 = VisionService.evaluate_image_similarity(hash_d10, [base_hash])
    assert dist10 == 10 and pen10 > 0.0 and match10 == base_hash

    pen11, dist11, match11 = VisionService.evaluate_image_similarity(hash_d11, [base_hash])
    assert dist11 == 11 and pen11 == 0.0 and match11 is None


def test_tc19_transformer_and_gemini_fallbacks():
    clf = TransformerTacticClassifier(simulate_failure=True)
    try:
        clf.classify("Chuyển cọc giữ phòng ngay lập tức")
        used_fallback = False
    except RuntimeError:
        labels, score, source = clf.fallback.classify("Chuyển cọc giữ phòng ngay lập tức")
        used_fallback = source == "linear_fallback" and "DEPOSIT" in labels and score > 0
    assert used_fallback is True

    gen = GeminiWhatIf(api_key="fake_key", simulate_failure=True)
    steps, src = gen.generate("Việc nhẹ lương cao nạp tiền làm nhiệm vụ", ["COMMISSION"])
    assert src == "template_fallback" and len(steps) >= 3


def test_tc21_lookup_history_saved_and_queried():
    client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "0987654321", "user_id": "usr-history-01", "channel": "WEB"},
    )
    hist = client.get("/api/v1/verify/history", params={"user_id": "usr-history-01"}).json()["data"]
    assert len(hist) >= 1
    assert hist[0]["entity_value"] == "0987654321"


def test_tc27_tc28_tc29_tc30_report_moderation_outbox_retry_and_48h_dispute():
    empty_rep = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "bank_account",
            "entity_value": "888877776666",
            "incident_type": "DEPOSIT_SCAM",
            "description": "Thiếu ảnh biên lai",
        },
        files={"evidence_image": ("empty.png", b"", "image/png")},
    )
    assert empty_rep.status_code == 400

    rep_res = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "bank_account",
            "entity_value": "888877776666",
            "incident_type": "DEPOSIT_SCAM",
            "description": "Lừa cọc ký túc xá ĐHQG",
        },
        files={"evidence_image": ("receipt.png", _png_bytes((20, 90, 200)), "image/png")},
    )
    assert rep_res.status_code == 201
    report_id = rep_res.json()["data"]["report_id"]

    mod_fail = client.post(
        f"/api/v1/admin/reports/{report_id}/moderate",
        json={"decision": "APPROVED", "simulate_sync_failure": True, "lat": 10.7626, "lng": 106.6823},
    )
    assert mod_fail.status_code == 200
    assert mod_fail.json()["data"]["sync_status"] == "FAILED"

    retry_res = client.post("/api/v1/admin/outbox/retry")
    assert retry_res.status_code == 200
    assert retry_res.json()["data"]["retried_count"] >= 1

    ver_after_approve = client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "bank_account", "value": "888877776666"},
    ).json()["data"]
    assert ver_after_approve["risk_level"] == "CRITICAL"

    raw_cccd = "079204001234"
    dsp_res = client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": report_id,
            "applicant_name": "Trần Chính Chủ",
            "applicant_phone": "0977888999",
            "citizen_id": raw_cccd,
            "reason": "Tài khoản bị kẻ gian mạo danh nhận hộ tiền bán hàng hợp pháp",
        },
        files=id_photos(),
    )
    assert dsp_res.status_code == 201
    dsp_data = dsp_res.json()["data"]
    assert "citizen_id_hash" not in dsp_data
    assert raw_cccd not in str(dsp_data)
    assert dsp_data["deadline_at"] is not None

    resolve_res = client.post(
        f"/api/v1/admin/disputes/{dsp_data['dispute_id']}/resolve",
        json={"decision": "ACCEPTED", "resolution_note": "Đã đối chiếu sao kê ngân hàng hợp lệ"},
    )
    assert resolve_res.status_code == 200

    ver_after_clear = client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "bank_account", "value": "888877776666"},
    ).json()["data"]
    assert ver_after_clear["risk_level"] == "SAFE"


def test_tc31_tc32_admin_banks_and_weight_sum_constraint():
    b_res = client.post(
        "/api/v1/admin/banks",
        json={
            "bin": "970418",
            "code": "BIDV",
            "short_name": "BIDV",
            "name": "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam",
            "account_no_regex": "^[0-9]{12,14}$",
        },
    )
    assert b_res.status_code == 200
    banks = client.get("/api/v1/admin/banks").json()["data"]
    assert any(b["bin"] == "970418" for b in banks)

    bad_cfg = client.put(
        "/api/v1/admin/configs",
        json={"w_graph": 0.50, "w_payment": 0.30, "w_script": 0.20, "w_image": 0.15},
    )
    assert bad_cfg.status_code == 400

    good_cfg = client.put(
        "/api/v1/admin/configs",
        json={"w_graph": 0.40, "w_payment": 0.25, "w_script": 0.20, "w_image": 0.15},
    )
    assert good_cfg.status_code == 200


def test_admin_rbac_blocks_normal_user_jwt_and_allows_admin_jwt():
    user_login = client.post("/api/v1/auth/login", json={"phone": "0912345678", "password": "Password123@"}).json()
    user_token = user_login["data"]["access_token"]
    denied = client.get("/api/v1/admin/configs", headers={"Authorization": f"Bearer {user_token}"})
    assert denied.status_code == 403

    admin_login = client.post("/api/v1/auth/login", json={"phone": "0900000001", "password": "Admin123@"}).json()
    admin_token = admin_login["data"]["access_token"]
    allowed = client.get("/api/v1/admin/configs", headers={"Authorization": f"Bearer {admin_token}"})
    assert allowed.status_code == 200


def test_security_blocks_admin_self_registration_and_validates_report_inputs():
    escalate = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Kẻ Gian", "phone": "0944111222", "password": "Password123@", "role": "admin"},
    )
    assert escalate.status_code == 403
    assert escalate.json()["detail"]["code"] == "ROLE_ESCALATION_FORBIDDEN"

    bad_phone_rep = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "phone_number",
            "entity_value": "not-a-phone",
            "incident_type": "PHISHING",
            "description": "Số điện thoại sai định dạng",
        },
        files={"evidence_image": ("receipt.png", _png_bytes(), "image/png")},
    )
    assert bad_phone_rep.status_code == 400
    assert bad_phone_rep.json()["detail"]["code"] == "INVALID_PHONE_NUMBER"

    bad_bank_rep = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "bank_account",
            "entity_value": "123",
            "incident_type": "DEPOSIT_SCAM",
            "description": "Số tài khoản quá ngắn",
        },
        files={"evidence_image": ("receipt.png", _png_bytes(), "image/png")},
    )
    assert bad_bank_rep.status_code == 400
    assert bad_bank_rep.json()["detail"]["code"] == "INVALID_BANK_ACCOUNT"

    nearby = client.get("/api/v1/alerts/nearby", params={"lat": 10.762622, "lng": 106.682333, "radius_km": 3}).json()["data"]
    assert len(nearby) >= 1
    assert "lat" in nearby[0] and "lng" in nearby[0]


def test_fcm_skips_unconfirmed_and_reports_failed_without_registered_device():
    from backend.app.services.fcm_service import FcmAdapter

    FcmAdapter.DEVICE_REGISTRY.clear()
    unconfirmed = FcmAdapter.dispatch_sos(
        alert_id="sos_unconf",
        guardians=[{"guardian_phone": "0999000111", "is_confirmed": False, "can_receive_sos": True}],
        payload={"user_id": "0911222333", "suspicious_entity": "0987654321", "credit_score": 10.0},
    )
    assert unconfirmed == []

    no_device = FcmAdapter.dispatch_sos(
        alert_id="sos_nodev",
        guardians=[{"guardian_phone": "0999000222", "is_confirmed": True, "can_receive_sos": True}],
        payload={"user_id": "0911222333", "suspicious_entity": "0987654321", "credit_score": 10.0},
    )
    assert len(no_device) == 1
    assert no_device[0]["delivery_status"] == "FAILED"
    assert no_device[0]["fcm_message_id"] is None


def test_sos_trigger_preserves_missing_coordinates():
    from backend.app.api.v1.endpoints.sos import SOS_EVENTS_LOG

    SOS_EVENTS_LOG.clear()
    res = client.post(
        "/api/v1/sos/trigger",
        json={"user_id": "0911222333", "suspicious_entity": "0987654321", "credit_score": 10.0},
    )
    assert res.status_code == 200
    assert SOS_EVENTS_LOG[-1]["lat"] is None
    assert SOS_EVENTS_LOG[-1]["lng"] is None
