import base64
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.services.vision_service import VisionService

VIETQR_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAASwAAAEsAQMAAABDsxw2AAAABlBMVEX///8AAABVwtN+AAAACXBIWXMAAA7EAAAOxAGVKw4bAAAB2UlEQVRoge2ZO7KDMAxFlaFIyRJYSpZmlpalsATKFJnoWT+bZFKkeAKKq8pYh0qj3zXRb1bYjej60hvmx4VnOU3hW4AlY4v6Bq6XL7rxs3orpj9OD4sUsHzsWm/WQYIlB4+RBUv5J7AdMQ3WGt4V2JkxogvfR02ollnA9sJafauX93pw00L3rQwCS8Di2rBRQlObfrEkcgOWjH2YpIyY/P3pA3Y0ZjFdPaE0pmIz0Sa4wPbA3Pt6D1xNKNlWgO2AydnH482SIt6GWTMCdjhGNo9pD2KdirlbLPgELBcrm9tYUpgtoWI8BpaP6VRMFixZUjRT3NszC1gmpnbTXt+WlLqblNWzaR776AXsYKxEQmlmUdvrQ12ZKTZKYJmYLO+jVzib0Lp3M78By8VcyIpCp5Kj7CbchzFgydii4640F5m4Qtoq3GYwYGfC2KqZmBW6JgvrjglsD0z9g70h3npzCX14BZaPdZu813P0HaLeZYCdASseOlPs/SXFE2ojswDLxRaNlGpctlHqd4l3xpk+nr2ApWDR0CfNFNeHS8j1kTLAdsJCnO8T19t4DOxMmIwEqoDpM5b+cfkeemD/jun30EWVpnFZZo0mCwNLxXqv79IWfVMagR2O/WZ/IIDyFH1zAQ8AAAAASUVORK5CYII="
)

def test_vietqr_url_parsing():
    url = "https://img.vietqr.io/image/970422-1029384756-compact2.png"
    data = VisionService.parse_vietqr_tlv(url)
    assert data.is_valid is True
    assert data.bank_bin == "970422"
    assert data.account_number == "1029384756"

def test_vietqr_emvco_tlv_rejects_missing_tag_38_and_bad_crc():
    missing_tag38 = "000201010212530370454061000005802VN6304C3DC"
    data_no_38 = VisionService.parse_vietqr_tlv(missing_tag38)
    assert data_no_38.is_valid is False
    assert data_no_38.raw_payload == missing_tag38

    bad_crc = "00020101021238560010A0000007270126000697040701120000444455550208QRIBFTTA53037045405500005802VN62160812QA1 TEST CRC63040000"
    data_bad_crc = VisionService.parse_vietqr_tlv(bad_crc)
    assert data_bad_crc.is_valid is False

    client = TestClient(app)
    r_no_38 = client.post("/api/v1/verify/vietqr", json={"qr_payload": missing_tag38})
    assert r_no_38.status_code == 400
    r_bad_crc = client.post("/api/v1/verify/vietqr", json={"qr_payload": bad_crc})
    assert r_bad_crc.status_code == 400

def test_vietqr_emvco_tlv_full_napas_parsing():
    raw_payload = "00020138420010A0000007270124000697042201101029384756540610000063040C0A"
    data = VisionService.parse_vietqr_tlv(raw_payload)
    assert data.is_valid is True
    assert data.bank_bin == "970422"
    assert data.account_number == "1029384756"
    assert data.amount == 100000.0


def test_vietqr_service_code_qribftta_does_not_overwrite_account_number():
    raw_payload = "00020101021238540010A00000072701240006970422011010293847560208QRIBFTTA530370454062500005802VN6304409F"
    data = VisionService.parse_vietqr_tlv(raw_payload)
    assert data.is_valid is True
    assert data.bank_bin == "970422"
    assert data.account_number == "1029384756"
    assert data.amount == 250000.0

def test_hamming_distance_identical():
    h1 = "a1b2c3d4e5f60718"
    h2 = "a1b2c3d4e5f60718"
    assert VisionService.hamming_distance(h1, h2) == 0

def test_hamming_distance_one_bit():
    h1 = "0000000000000000"
    h2 = "0000000000000001"
    assert VisionService.hamming_distance(h1, h2) == 1

def test_evaluate_image_similarity_match():
    known = ["a1b2c3d4e5f60718"]
    target = "a1b2c3d4e5f60719"
    penalty, dist, matched = VisionService.evaluate_image_similarity(target, known)
    assert dist == 1
    assert penalty > 90.0
    assert matched == "a1b2c3d4e5f60718"

def test_evaluate_image_similarity_safe():
    known = ["0000000000000000"]
    target = "ffffffffffffffff"
    penalty, dist, matched = VisionService.evaluate_image_similarity(target, known)
    assert dist == 64
    assert penalty == 0.0
    assert matched is None


def test_qr_image_endpoint_decodes_real_vietqr_png():
    png_bytes = base64.b64decode(VIETQR_PNG_B64)
    client = TestClient(app)
    res = client.post(
        "/api/v1/verify/qr-image",
        files={"image": ("vietqr.png", png_bytes, "image/png")},
    )
    assert res.status_code == 200
    body = res.json()["data"]
    assert body["is_valid"] is True
    assert body["bank_bin"] == "970422"
    assert body["bank_name"] == "MBBank"
    assert body["account_number"] == "1029384756"
    assert body["amount"] == 100000.0
