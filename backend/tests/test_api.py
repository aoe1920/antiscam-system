import pytest
from fastapi.testclient import TestClient

from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import ConfigRepository, LookupRepository

client = TestClient(app)

def test_health_check_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "SmartGuard"


def test_keepalive_endpoint():
    response = client.get("/keepalive")
    assert response.status_code == 200
    assert response.json()["status"] == "awake"

    head_response = client.head("/keepalive")
    assert head_response.status_code == 200
    assert head_response.content == b""



def test_api_v1_info_endpoint():
    response = client.get("/api/v1")
    assert response.status_code == 200
    data = response.json()
    assert data["service"] == "SmartGuard"
    assert "verify" in data["groups"]


def test_verify_entity_api_fast_path():
    payload = {
        "entity_type": "phone_number",
        "value": "0987654321"
    }
    response = client.post("/api/v1/verify/entity", json=payload)
    assert response.status_code == 200
    res = response.json()
    assert res["success"] is True
    assert res["data"]["risk_level"] == "CRITICAL"
    assert res["data"]["trigger_sos"] is True

def test_verify_vietqr_api():
    payload = {
        "qr_payload": "https://img.vietqr.io/image/970422-1029384756-compact2.png"
    }
    response = client.post("/api/v1/verify/vietqr", json=payload)
    assert response.status_code == 200
    res = response.json()
    assert res["success"] is True
    assert res["data"]["bank_bin"] == "970422"
    assert res["data"]["bank_name"] == "MBBank"
    assert res["data"]["account_number"] == "1029384756"

def test_verify_image_phash_api():
    payload = {
        "phash": "a1b2c3d4e5f60718"
    }
    response = client.post("/api/v1/verify/image-phash", json=payload)
    assert response.status_code == 200
    res = response.json()
    assert res["success"] is True
    assert res["data"]["is_duplicate_scam_image"] is True
    assert res["data"]["min_hamming_distance"] == 0


@pytest.fixture
def graph_hop_entities():
    entries = [
        ("0933100211", 1, "Liên kết trực tiếp k=1"),
        ("9001002001", 1, "STK trực tiếp k=1"),
        ("0933100212", 2, "Liên kết gián tiếp k=2"),
        ("9001002002", 2, "STK trung gian k=2"),
        ("0933100213", 3, "Liên kết đường dây k=3"),
        ("9001002003", 3, "STK đường dây k=3"),
        ("0933100214", 4, "Liên kết xa k=4"),
        ("9001002004", 4, "STK liên kết xa k=4"),
    ]
    for value, depth, reason in entries:
        GraphService.register_offline(value, depth, reason)
    try:
        yield
    finally:
        for value, _, _ in entries:
            GraphService.unregister_offline(value)


@pytest.mark.parametrize(
    ("entity_type", "value", "expected_depth", "expected_score"),
    [
        ("phone_number", "0933100211", 1, 15.0),
        ("bank_account", "9001002001", 1, 15.0),
        ("phone_number", "0933100212", 2, 56.0),
        ("bank_account", "9001002002", 2, 56.0),
        ("phone_number", "0933100213", 3, 68.0),
        ("bank_account", "9001002003", 3, 68.0),
    ],
)
def test_verify_entity_graph_hops_within_limit_critical_and_sos(
    graph_hop_entities,
    entity_type: str,
    value: str,
    expected_depth: int,
    expected_score: float,
):
    response = client.post("/api/v1/verify/entity", json={"entity_type": entity_type, "value": value})
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["risk_level"] == "CRITICAL"
    assert data["trigger_sos"] is True
    assert data["graph_depth"] == expected_depth
    assert data["credit_score"] == expected_score
    assert len(data["what_if_scenarios"]) > 0


@pytest.mark.parametrize(
    ("account_number", "expected_score"),
    [
        ("9001002002", 56.0),
        ("9001002003", 68.0),
    ],
)
def test_verify_vietqr_graph_hops_2_and_3_critical_and_sos(
    graph_hop_entities,
    account_number: str,
    expected_score: float,
):
    qr_payload = f"https://img.vietqr.io/image/970422-{account_number}-compact2.png"
    response = client.post("/api/v1/verify/vietqr", json={"qr_payload": qr_payload})
    assert response.status_code == 200
    acc_ver = response.json()["data"]["account_verification"]
    assert acc_ver["risk_level"] == "CRITICAL"
    assert acc_ver["trigger_sos"] is True
    assert acc_ver["credit_score"] == expected_score


def test_verify_entity_beyond_hops_unlinked_and_custom_max_hops(graph_hop_entities, monkeypatch):
    res_k4 = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": "0933100214"})
    assert res_k4.status_code == 200
    d4 = res_k4.json()["data"]
    assert d4["risk_level"] == "SAFE"
    assert d4["trigger_sos"] is False
    assert d4["graph_depth"] == 4

    res_unlinked = client.post("/api/v1/verify/entity", json={"entity_type": "bank_account", "value": "9001002005"})
    assert res_unlinked.status_code == 200
    d0 = res_unlinked.json()["data"]
    assert d0["risk_level"] == "SAFE"
    assert d0["trigger_sos"] is False
    assert d0["graph_depth"] == 0
    assert d0["credit_score"] == 100.0

    monkeypatch.setitem(ConfigRepository.CONFIGS, "graph_max_hops", 2)

    res_k2 = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": "0933100212"})
    assert res_k2.status_code == 200
    d2 = res_k2.json()["data"]
    assert d2["risk_level"] == "CRITICAL"
    assert d2["trigger_sos"] is True
    assert d2["credit_score"] == 56.0

    res_k3 = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": "0933100213"})
    assert res_k3.status_code == 200
    d3 = res_k3.json()["data"]
    assert d3["risk_level"] == "CAUTION"
    assert d3["trigger_sos"] is False
    assert d3["graph_depth"] == 3
    assert d3["credit_score"] == 68.0


def test_verify_entity_official_hotline_stays_safe_and_whitelisted():
    response = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": "1900545413"})
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["risk_level"] == "SAFE"
    assert data["is_whitelisted"] is True
    assert data["trigger_sos"] is False
    assert data["credit_score"] == 100.0


def test_verify_entity_history_records_critical_and_what_if_for_hops_2_and_3(graph_hop_entities, monkeypatch):
    monkeypatch.setattr(LookupRepository, "HISTORY", [])
    user_phone = "0933100250"

    r2 = client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "phone_number", "value": "0933100212", "user_id": user_phone},
    )
    r3 = client.post(
        "/api/v1/verify/entity",
        json={"entity_type": "bank_account", "value": "9001002003", "user_id": user_phone},
    )
    assert r2.status_code == 200 and r3.status_code == 200
    assert r2.json()["data"]["what_if_scenarios"]
    assert r3.json()["data"]["what_if_scenarios"]

    token = create_access_token({"sub": "usr-hop-hist", "phone": user_phone, "role": "user"})
    hist = client.get(
        "/api/v1/verify/history",
        params={"user_id": user_phone},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert hist.status_code == 200
    items = {item["entity_value"]: item for item in hist.json()["data"]}
    assert items["0933100212"]["risk_level"] == "CRITICAL"
    assert items["0933100212"]["credit_score"] == 56.0
    assert items["0933100212"]["what_if_text"].strip() != ""
    assert items["9001002003"]["risk_level"] == "CRITICAL"
    assert items["9001002003"]["credit_score"] == 68.0
    assert items["9001002003"]["what_if_text"].strip() != ""
