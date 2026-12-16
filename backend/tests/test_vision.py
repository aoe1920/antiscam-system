import base64
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.services.vision_service import VisionService

VIETQR_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAASwAAAEsAQMAAABDsxw2AAAABlBMVEX///8AAABVwtN+AAAACXBIWXMAAA7EAAAOxAGVKw4bAAABUklEQVRoge2YyY3FIBBEIYIJwaE6VUJwBL8HegOPrC/fhpKqxAGZ51PRC13KO50Sukr5kf5FWhX5lFLzRBqxPbDLXetY/zA2flT7qaoSg8PM92l99/1Q61tNnhgo5tZnOBPDxzyuexR/vyHEtsdmirY1sK+ZnNjmmIQmVn2liEFhzxrh/ELEtsTO9D02np+tobJFDA0bXbE2xrHJVupmPTEkrHg3ZZirZVB72SUGg0Ur5YCX3WAO0WtADAkrOV8SiRFiicx8i2ti/46d4sU0jVMr831KDBDTlGuvmJl4RZZoJQaJzWXz3vSdGChWlmL6R63eZoPEELBVEpU3KvLDo4bY/tiZLmeWbjnvtRn++I0YErbM8C2olwF+ZmliYFj6LtEkK2CaZZcYJGZt1aHns9oSw8b0AsyumBgoZkrr1yjWuZMQA8MkdOV758l6YjjYO/0CASDwwdk9dU0AAAAASUVORK5CYII="
)

def test_vietqr_url_parsing():
    url = "https://img.vietqr.io/image/970422-1029384756-compact2.png"
    data = VisionService.parse_vietqr_tlv(url)
    assert data.is_valid is True
    assert data.bank_bin == "970422"
    assert data.account_number == "1029384756"

def test_vietqr_emvco_tlv_parsing():
    raw_payload = "0002015406100000"
    data = VisionService.parse_vietqr_tlv(raw_payload)
    assert data.is_valid is True
    assert data.amount == 100000.0

def test_vietqr_emvco_tlv_full_napas_parsing():
    raw_payload = "00020138420010A00000072701240006970422011010293847565406100000"
    data = VisionService.parse_vietqr_tlv(raw_payload)
    assert data.is_valid is True
    assert data.bank_bin == "970422"
    assert data.account_number == "1029384756"
    assert data.amount == 100000.0


def test_vietqr_service_code_qribftta_does_not_overwrite_account_number():
    raw_payload = "00020101021238540010A00000072701240006970422011010293847560208QRIBFTTA530370454062500005802VN6304ABCD"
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
