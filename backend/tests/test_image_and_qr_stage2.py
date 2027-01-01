import importlib.util
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

import pytest
import qrcode
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

from backend.app.main import app
from backend.app.services.graph_service import GraphService
from backend.app.services.qr_classifier import classify_qr_payload
from backend.app.services.repositories import OutboxSyncService
from backend.app.services.short_link_service import ShortLinkService
from backend.app.services.vision_service import VisionService

client = TestClient(app)

VALID_VIETQR = "00020101021238540010A00000072701240006970422011010293847560208QRIBFTTA530370454062500005802VN6304409F"


def _make_qr_png(payload: str) -> bytes:
    img = qrcode.make(payload)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_text_png(lines, size=(720, 300), bg=(255, 255, 255), fg=(15, 15, 15)) -> bytes:
    img = Image.new("RGB", size, bg)
    draw = ImageDraw.Draw(img)
    font_path = next(
        (p for p in ("C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf") if Path(p).is_file()),
        None,
    )
    font = ImageFont.truetype(font_path, 30) if font_path else ImageFont.load_default()
    y = 40
    for line in lines:
        draw.text((30, y), line, fill=fg, font=font)
        y += 55
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_blank_patterned_png(color=(210, 220, 230)) -> bytes:
    img = Image.new("RGB", (320, 240), color)
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 150, 120], fill=(120, 140, 160))
    draw.ellipse([180, 90, 290, 200], fill=(90, 110, 130))
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture
def isolated_phashes():
    saved = list(OutboxSyncService.APPROVED_PHASHES)
    yield OutboxSyncService.APPROVED_PHASHES
    OutboxSyncService.APPROVED_PHASHES[:] = saved


@pytest.fixture
def flagged_account():
    acc = "190000000881"
    GraphService.register_offline(acc, 1, "Báo cáo giả lập kiểm thử ảnh")
    yield acc
    GraphService.unregister_offline(acc)


def test_qr_classifier_all_kinds_and_group_invites():
    assert classify_qr_payload(VALID_VIETQR)["qr_kind"] == "vietqr"
    assert classify_qr_payload("https://img.vietqr.io/image/970422-190000000123-compact2.png")["qr_kind"] == "vietqr"

    zalo = classify_qr_payload("https://zalo.me/g/demogroup123")
    assert zalo["qr_kind"] == "group_invite"
    assert zalo["group_invite_platform"] == "zalo"
    assert zalo["group_invite_warning"]

    tg1 = classify_qr_payload("t.me/+demoInviteCode")
    assert tg1["qr_kind"] == "group_invite" and tg1["group_invite_platform"] == "telegram"
    tg2 = classify_qr_payload("https://telegram.me/joinchat/demoInviteCode")
    assert tg2["qr_kind"] == "group_invite" and tg2["group_invite_platform"] == "telegram"

    ms = classify_qr_payload("https://m.me/j/demoInviteCode")
    assert ms["qr_kind"] == "group_invite" and ms["group_invite_platform"] == "messenger"

    # Spoofed userinfo must not classify as group_invite.
    spoof = classify_qr_payload("https://zalo.me@demo-phish.example/g/abc")
    assert spoof["qr_kind"] == "link"
    assert spoof["group_invite_platform"] is None

    assert classify_qr_payload("https://vietcombank.com.vn")["qr_kind"] == "link"
    assert classify_qr_payload("demo-check.example/login")["qr_kind"] == "link"
    assert classify_qr_payload("Chuyển tiền giúp tôi")["qr_kind"] == "text"
    assert classify_qr_payload("123.45")["qr_kind"] == "text"

    for payload in (
        "WIFI:T:WPA;S:DemoNet;P:12345678;;",
        "BEGIN:VCARD\nFN:Demo\nEND:VCARD",
        "BEGIN:VEVENT\nSUMMARY:Meet\nEND:VEVENT",
        "SMSTO:0900000111:Hello",
        "sms:0900000111",
        "MATMSG:TO:a@example.com;;",
        "mailto:a@example.com",
        "TEL:0900000111",
        "geo:10.76,106.68",
        "A" * 2001,
    ):
        res = classify_qr_payload(payload)
        assert res["qr_kind"] == "unsupported", payload[:30]
        assert res["kind_message"]


def test_verify_qr_endpoint_routes_and_never_opens_urls():
    with patch.object(ShortLinkService, "destination", side_effect=AssertionError("must not fetch URL")):
        r_vietqr = client.post("/api/v1/verify/qr", json={"qr_payload": VALID_VIETQR})
        assert r_vietqr.status_code == 200
        d_vq = r_vietqr.json()["data"]
        assert d_vq["qr_kind"] == "vietqr"
        assert d_vq["vietqr"]["account_number"] == "1029384756"
        assert d_vq["vietqr"]["account_verification"]["risk_level"] == "CRITICAL"

        r_group = client.post("/api/v1/verify/qr", json={"qr_payload": "https://zalo.me/g/demogroup99"})
        assert r_group.status_code == 200
        d_grp = r_group.json()["data"]
        assert d_grp["qr_kind"] == "group_invite"
        assert d_grp["group_invite_platform"] == "zalo"
        assert "nhóm" in d_grp["group_invite_warning"].lower()
        assert d_grp["url_verification"] is not None

        r_link = client.post("/api/v1/verify/qr", json={"qr_payload": "https://bit.ly/demo-qr-test"})
        assert r_link.status_code == 200
        assert r_link.json()["data"]["qr_kind"] == "link"
        assert r_link.json()["data"]["url_verification"] is not None

        r_text = client.post("/api/v1/verify/qr", json={"qr_payload": "Chuyen coc giu cho 500k gap"})
        assert r_text.status_code == 200
        d_txt = r_text.json()["data"]
        assert d_txt["qr_kind"] == "text"
        assert d_txt["text_verification"] is not None

        r_wifi = client.post("/api/v1/verify/qr", json={"qr_payload": "WIFI:T:WPA;S:Demo;P:secret;;"})
        assert r_wifi.status_code == 200
        d_wifi = r_wifi.json()["data"]
        assert d_wifi["qr_kind"] == "unsupported"
        assert d_wifi["vietqr"] is None and d_wifi["url_verification"] is None and d_wifi["text_verification"] is None


def test_verify_qr_image_keeps_legacy_fields_and_adds_classification():
    png_group = _make_qr_png("https://t.me/+demoChannelCode")
    r_group = client.post("/api/v1/verify/qr-image", files={"image": ("grp.png", png_group, "image/png")})
    assert r_group.status_code == 200
    d_grp = r_group.json()["data"]
    assert d_grp["is_valid"] is False
    assert d_grp["qr_kind"] == "group_invite"
    assert d_grp["group_invite_platform"] == "telegram"
    assert d_grp["group_invite_warning"]
    assert d_grp["kind_message"]

    png_wifi = _make_qr_png("WIFI:T:WPA;S:TestNet;P:pass1234;;")
    r_wifi = client.post("/api/v1/verify/qr-image", files={"image": ("wifi.png", png_wifi, "image/png")})
    assert r_wifi.status_code == 200
    assert r_wifi.json()["data"]["qr_kind"] == "unsupported"


_HAS_RAPIDOCR = importlib.util.find_spec("rapidocr_onnxruntime") is not None


@pytest.mark.skipif(not _HAS_RAPIDOCR, reason="rapidocr-onnxruntime not installed")
def test_verify_image_screenshot_with_reported_account_and_edit_override(flagged_account):
    img_bytes = _make_text_png(["Thong bao chuyen khoan", f"STK: {flagged_account}", "Vietcombank"])
    res = client.post("/api/v1/verify/image", files={"image": ("msg.png", img_bytes, "image/png")})
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["unreadable"] is False
    assert flagged_account in data["extracted_entities"]["bank_accounts"]
    assert data["risk_level"] == "CRITICAL"
    assert data["trigger_sos"] is True

    # User edits misread OCR text to a clean message -> re-check uses edited_content.
    r_edit = client.post(
        "/api/v1/verify/image",
        files={"image": ("msg.png", img_bytes, "image/png")},
        data={"content": "Chúc mừng sinh nhật bạn nhé"},
    )
    assert r_edit.status_code == 200
    d_edit = r_edit.json()["data"]
    assert d_edit["edited_content"] == "Chúc mừng sinh nhật bạn nhé"
    assert flagged_account not in d_edit["extracted_entities"]["bank_accounts"]
    assert d_edit["risk_level"] == "SAFE"


def test_verify_image_vietqr_only():
    qr_png = _make_qr_png(VALID_VIETQR)
    res = client.post("/api/v1/verify/image", files={"image": ("vq.png", qr_png, "image/png")})
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["unreadable"] is False
    assert data["qr"]["qr_kind"] == "vietqr"
    assert data["qr"]["vietqr"]["account_number"] == "1029384756"
    assert data["risk_level"] == "CRITICAL"


def test_verify_image_duplicate_scam_hash_and_unreadable(isolated_phashes):
    blank_bytes = _make_blank_patterned_png()
    phash = VisionService.compute_phash(blank_bytes)

    # Without hash in APPROVED_PHASHES -> unreadable, NOT SAFE.
    isolated_phashes[:] = [h for h in isolated_phashes if h != phash]
    r_un = client.post("/api/v1/verify/image", files={"image": ("blank.png", blank_bytes, "image/png")})
    assert r_un.status_code == 200
    d_un = r_un.json()["data"]
    assert d_un["unreadable"] is True
    assert d_un["risk_level"] == "UNVERIFIED"
    assert d_un["risk_level"] != "SAFE"
    assert d_un["credit_score"] == 50.0
    assert d_un["trigger_sos"] is False
    assert d_un["image_match"]["is_duplicate"] is False

    # With hash in APPROVED_PHASHES -> duplicate CRITICAL, capped <= 24.9, never "Chưa có dữ liệu".
    isolated_phashes.append(phash)
    r_dup = client.post("/api/v1/verify/image", files={"image": ("dup.png", blank_bytes, "image/png")})
    assert r_dup.status_code == 200
    d_dup = r_dup.json()["data"]
    assert d_dup["unreadable"] is False
    assert d_dup["image_match"]["is_duplicate"] is True
    assert d_dup["image_match"]["similarity_percent"] == 100.0
    assert d_dup["risk_level"] == "CRITICAL"
    assert d_dup["credit_score"] <= 24.9
    assert d_dup["trigger_sos"] is True
    assert "chưa có dữ liệu" not in d_dup["message"].lower()
    assert any("ảnh trùng" in p.lower() for p in d_dup["detected_patterns"])


def test_verify_image_rejects_invalid_and_oversized():
    r_bad = client.post("/api/v1/verify/image", files={"image": ("bad.txt", b"not an image", "text/plain")})
    assert r_bad.status_code == 400
    r_big = client.post(
        "/api/v1/verify/image",
        files={"image": ("big.png", b"\x89PNG" + b"\x00" * (VisionService.MAX_IMAGE_BYTES + 1), "image/png")},
    )
    assert r_big.status_code == 413


@pytest.mark.skipif(not _HAS_RAPIDOCR, reason="rapidocr-onnxruntime not installed")
def test_eval_image_ocr_20_meets_90_percent_accuracy():
    from scripts.eval_image_ocr_20 import evaluate_20_images

    report = evaluate_20_images()
    assert report["total"] == 20
    assert report["accuracy_percent"] >= 90.0
