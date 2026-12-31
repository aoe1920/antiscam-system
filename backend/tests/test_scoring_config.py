import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.repositories import ConfigRepository

client = TestClient(app)


@pytest.fixture(autouse=True)
def configs(monkeypatch):
    monkeypatch.setattr(ConfigRepository, "CONFIGS", dict(ConfigRepository.CONFIGS))


def _config():
    res = client.get("/api/v1/scoring/config")
    assert res.status_code == 200
    return res.json()["data"]


def test_the_public_configuration_has_weights_and_thresholds_only():
    assert _config() == {
        "weights": {"graph": 0.4, "psychology": 0.25, "community": 0.2, "image": 0.15},
        "thresholds": {"safe": 80.0, "caution": 50.0, "high_risk": 25.0},
    }


def test_what_an_admin_changes_is_what_everyone_sees():
    update = {"w_graph": 0.3, "w_payment": 0.3, "w_script": 0.2, "w_image": 0.2, "threshold_safe": 85, "graph_max_hops": 2}
    assert client.put("/api/v1/admin/configs", json=update).status_code == 200
    config = _config()
    assert config["weights"] == {"graph": 0.3, "psychology": 0.3, "community": 0.2, "image": 0.2}
    assert config["thresholds"] == {"safe": 85.0, "caution": 50.0, "high_risk": 25.0}
    assert set(config) == {"weights", "thresholds"}


def test_the_public_configuration_cannot_be_changed():
    assert client.put("/api/v1/scoring/config", json={"w_graph": 1}).status_code == 405
