from io import BytesIO
import pytest
from PIL import Image
from fastapi.testclient import TestClient
from backend.app.api.v1.endpoints import disputes as disputes_endpoint
from backend.app.api.v1.endpoints import reports as reports_endpoint
from backend.app.core.config import settings
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.tests.photos import id_photos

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

    admin_token = create_access_token({"sub": "usr-test-admin", "phone": "0900000001", "role": "admin"})
    list_resp = client.get("/api/v1/reports", headers={"Authorization": f"Bearer {admin_token}"})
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


def _seed_admin_list_records(monkeypatch):
    seeded_reports = [
        {
            "report_id": "rep_guard_901",
            "reporter_id": "0933100211",
            "entity_type": "bank_account",
            "entity_value": "990011223344",
            "incident_type": "DEPOSIT_SCAM",
            "description": "Ho so to cao noi bo 901",
            "status": "PENDING_VERIFICATION",
            "sync_status": "PENDING",
            "evidence_phash": "1122334455667788",
            "evidence_url": "https://storage.smartguard.vn/evidence/rep_guard_901.png",
            "created_at": "2026-11-10T10:00:00Z",
        },
        {
            "report_id": "rep_guard_902",
            "reporter_id": "anon:198.51.100.9",
            "entity_type": "phone_number",
            "entity_value": "0933100212",
            "incident_type": "PHISHING",
            "description": "Ho so to cao noi bo 902",
            "status": "PENDING_VERIFICATION",
            "sync_status": "PENDING",
            "evidence_phash": "8877665544332211",
            "evidence_url": "https://storage.smartguard.vn/evidence/rep_guard_902.png",
            "created_at": "2026-11-10T10:05:00Z",
        },
    ]
    seeded_disputes = [
        {
            "dispute_id": "dsp_guard_901",
            "report_id": "rep_guard_901",
            "applicant_name": "Nguyen Van Kiem Thu",
            "applicant_phone": "0933100221",
            "citizen_id_hash": "a" * 64,
            "reason": "Ly do khieu nai noi bo 901",
            "citizen_id_front_url": "https://storage.smartguard.vn/kyc/front_901.jpg",
            "citizen_id_back_url": "https://storage.smartguard.vn/kyc/back_901.jpg",
            "bank_confirmation_url": "https://storage.smartguard.vn/kyc/bank_901.jpg",
            "status": "PROCESSING",
            "sync_status": "PENDING",
            "deadline_at": "2026-11-12T10:00:00Z",
            "created_at": "2026-11-10T10:10:00Z",
        },
        {
            "dispute_id": "dsp_guard_902",
            "report_id": "rep_guard_902",
            "applicant_name": "Tran Thi Kiem Thu",
            "applicant_phone": "0933100222",
            "citizen_id_hash": "b" * 64,
            "reason": "Ly do khieu nai noi bo 902",
            "citizen_id_front_url": "https://storage.smartguard.vn/kyc/front_902.jpg",
            "citizen_id_back_url": "https://storage.smartguard.vn/kyc/back_902.jpg",
            "bank_confirmation_url": None,
            "status": "PROCESSING",
            "sync_status": "PENDING",
            "deadline_at": "2026-11-12T10:15:00Z",
            "created_at": "2026-11-10T10:15:00Z",
        },
    ]
    monkeypatch.setattr(reports_endpoint, "REPORT_STORE", seeded_reports)
    monkeypatch.setattr(disputes_endpoint, "DISPUTE_STORE", seeded_disputes)
    return {
        "/api/v1/reports": [
            "rep_guard_901",
            "Ho so to cao noi bo 901",
            "990011223344",
            "rep_guard_901.png",
            "0933100211",
        ],
        "/api/v1/disputes": [
            "dsp_guard_901",
            "rep_guard_901",
            "Ly do khieu nai noi bo 901",
            "0933100221",
            "front_901.jpg",
            "back_901.jpg",
            "bank_901.jpg",
        ],
    }


@pytest.mark.parametrize("path", ["/api/v1/reports", "/api/v1/disputes"])
@pytest.mark.parametrize("app_env", ["development", "test", "production"])
def test_admin_lists_reject_missing_and_invalid_tokens_in_all_envs(monkeypatch, path, app_env):
    sentinels = _seed_admin_list_records(monkeypatch)[path]
    monkeypatch.setattr(settings, "APP_ENV", app_env)

    valid_admin = create_access_token({"sub": "adm-1", "phone": "0933100200", "role": "admin"})
    expired_admin = create_access_token({"sub": "adm-1", "phone": "0933100200", "role": "admin"}, expires_delta=-10)
    tampered_admin = valid_admin[:-3] + ("AAA" if not valid_admin.endswith("AAA") else "BBB")

    cases = [
        (None, "ADMIN_TOKEN_REQUIRED"),
        ("", "ADMIN_TOKEN_REQUIRED"),
        ("   ", "ADMIN_TOKEN_REQUIRED"),
        ("Basic abc", "INVALID_AUTH_HEADER"),
        ("Token abc", "INVALID_AUTH_HEADER"),
        ("Bearer", "INVALID_AUTH_HEADER"),
        ("Bearer ", "TOKEN_EXPIRED_OR_INVALID"),
        ("Bearer broken.jwt.token", "TOKEN_EXPIRED_OR_INVALID"),
        (f"Bearer {tampered_admin}", "TOKEN_EXPIRED_OR_INVALID"),
        (f"Bearer {expired_admin}", "TOKEN_EXPIRED_OR_INVALID"),
    ]
    for auth_value, expected_code in cases:
        headers = {} if auth_value is None else {"Authorization": auth_value}
        res = client.get(path, headers=headers)
        body = res.json()
        assert res.status_code == 401, (path, app_env, auth_value, body)
        assert body["detail"]["code"] == expected_code
        assert "data" not in body
        for secret in sentinels:
            assert secret not in res.text


@pytest.mark.parametrize("path", ["/api/v1/reports", "/api/v1/disputes"])
@pytest.mark.parametrize("role", ["user", "guardian"])
def test_admin_lists_reject_non_admin_roles(monkeypatch, path, role):
    sentinels = _seed_admin_list_records(monkeypatch)[path]
    token = create_access_token({"sub": f"usr-{role}", "phone": "0933100205", "role": role})
    res = client.get(path, headers={"Authorization": f"Bearer {token}"})
    body = res.json()
    assert res.status_code == 403
    assert body["detail"]["code"] == "ADMIN_REQUIRED"
    assert "data" not in body
    for secret in sentinels:
        assert secret not in res.text


def test_admin_lists_return_full_records_and_enforce_limit_for_admin(monkeypatch):
    _seed_admin_list_records(monkeypatch)
    admin_token = create_access_token({"sub": "usr-test-admin", "phone": "0900000001", "role": "admin"})
    headers = {"Authorization": f"Bearer {admin_token}"}

    rep_res = client.get("/api/v1/reports", headers=headers)
    assert rep_res.status_code == 200
    rep_body = rep_res.json()
    assert rep_body["success"] is True
    assert len(rep_body["data"]) == 2
    assert rep_body["data"][0]["report_id"] == "rep_guard_901"
    assert rep_body["data"][0]["reporter_id"] == "0933100211"
    assert rep_body["data"][0]["entity_value"] == "990011223344"
    assert rep_body["data"][0]["description"] == "Ho so to cao noi bo 901"
    assert rep_body["data"][0]["evidence_url"] == "https://storage.smartguard.vn/evidence/rep_guard_901.png"
    assert rep_body["data"][1]["reporter_id"] == "anon:198.51.100.9"

    dsp_res = client.get("/api/v1/disputes", headers=headers)
    assert dsp_res.status_code == 200
    dsp_body = dsp_res.json()
    assert dsp_body["success"] is True
    assert len(dsp_body["data"]) == 2
    assert dsp_body["data"][0]["dispute_id"] == "dsp_guard_901"
    assert dsp_body["data"][0]["applicant_phone"] == "0933100221"
    assert dsp_body["data"][0]["reason"] == "Ly do khieu nai noi bo 901"
    assert dsp_body["data"][0]["citizen_id_front_url"] == "https://storage.smartguard.vn/kyc/front_901.jpg"
    assert dsp_body["data"][0]["citizen_id_back_url"] == "https://storage.smartguard.vn/kyc/back_901.jpg"
    assert dsp_body["data"][0]["bank_confirmation_url"] == "https://storage.smartguard.vn/kyc/bank_901.jpg"

    for path in ("/api/v1/reports", "/api/v1/disputes"):
        one_res = client.get(path, params={"limit": 1}, headers=headers)
        assert one_res.status_code == 200
        assert len(one_res.json()["data"]) == 1
        assert client.get(path, params={"limit": 0}, headers=headers).status_code == 422
        assert client.get(path, params={"limit": 101}, headers=headers).status_code == 422


def test_public_report_dispute_reputation_and_nearby_alerts_without_auth():
    png_bytes = _make_sample_png_bytes()
    rep_res = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": "phone_number",
            "entity_value": "0933100241",
            "incident_type": "PHISHING",
            "description": "Bao cao cong khai khong can dang nhap",
            "reporter_id": "0933100242",
        },
        files={"evidence_image": ("proof.png", png_bytes, "image/png")},
    )
    assert rep_res.status_code == 201
    report_id = rep_res.json()["data"]["report_id"]

    dsp_res = client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": report_id,
            "applicant_name": "Chu So Huu Kiem Thu",
            "applicant_phone": "0933100241",
            "citizen_id": "079200012345",
            "reason": "Khieu nai cong khai khong can dang nhap",
        },
        files=id_photos(),
    )
    assert dsp_res.status_code == 201

    reputation_res = client.get("/api/v1/reports/reputation/0933100242")
    assert reputation_res.status_code == 200
    assert "reputation_score" in reputation_res.json()["data"]

    nearby_res = client.get("/api/v1/alerts/nearby?lat=10.762622&lng=106.682333&radius_km=3")
    assert nearby_res.status_code == 200
    assert isinstance(nearby_res.json()["data"], list)
