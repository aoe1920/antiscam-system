from io import BytesIO
from PIL import Image
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def _make_sample_png_bytes() -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (32, 32), color=(220, 40, 40))
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_verify_image_phash_multipart_upload():
    png_bytes = _make_sample_png_bytes()
    response = client.post(
        "/api/v1/verify/image-phash",
        files={"image": ("room.png", png_bytes, "image/png")},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert len(data["calculated_phash"]) == 16
    assert "is_duplicate_scam_image" in data


def test_verify_image_phash_invalid_file_rejected():
    response = client.post(
        "/api/v1/verify/image-phash",
        files={"image": ("broken.png", b"not-an-image", "image/png")},
    )
    assert response.status_code == 400


def test_graph_entity_tree_known_syndicate():
    response = client.get("/api/v1/graph/entity-tree?entity_value=1029384756&max_depth=3")
    assert response.status_code == 200
    elements = response.json()["data"]["elements"]
    assert len(elements["nodes"]) >= 3
    assert len(elements["edges"]) >= 2


def test_graph_entity_tree_unknown_entity():
    response = client.get("/api/v1/graph/entity-tree?entity_value=0999888777")
    assert response.status_code == 200
    elements = response.json()["data"]["elements"]
    assert len(elements["nodes"]) == 1
    assert elements["nodes"][0]["data"]["is_violation"] is False


def test_submit_and_list_reports():
    png_bytes = _make_sample_png_bytes()
    response = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "bank_account",
            "entity_value": "1029384756",
            "incident_type": "DEPOSIT_SCAM",
            "description": "Thuê phòng trọ chuyển cọc xong chặn Zalo",
        },
        files={"evidence_image": ("receipt.png", png_bytes, "image/png")},
    )
    assert response.status_code == 201
    res_data = response.json()["data"]
    assert res_data["status"] == "PENDING_VERIFICATION"
    assert len(res_data["evidence_phash"]) == 16

    list_resp = client.get("/api/v1/reports")
    assert list_resp.status_code == 200
    assert any(r["report_id"] == res_data["report_id"] for r in list_resp.json()["data"])


def test_sos_and_nearby_alerts_flow():
    link_resp = client.post(
        "/api/v1/sos/link-guardian",
        json={"user_phone": "0912345678", "guardian_phone": "0988776655", "relationship": "Con trai"},
    )
    assert link_resp.status_code == 200
    assert link_resp.json()["data"]["guardians_count"] >= 1

    sos_resp = client.post(
        "/api/v1/sos/trigger",
        json={
            "user_id": "0912345678",
            "suspicious_entity": "1029384756",
            "risk_score": 15.0,
            "lat": 10.762622,
            "lng": 106.682333,
        },
    )
    assert sos_resp.status_code == 200
    assert sos_resp.json()["success"] is True

    alerts_resp = client.get("/api/v1/alerts/nearby?lat=10.762622&lng=106.682333&radius_km=3")
    assert alerts_resp.status_code == 200
    alerts = alerts_resp.json()["data"]
    assert len(alerts) >= 1
    assert alerts[0]["risk_level"] == "CRITICAL"
