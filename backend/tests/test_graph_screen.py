import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import graph as graph_endpoint
from backend.app.main import app
from backend.app.services.repositories import OutboxSyncService
from backend.tests.fake_neo4j import FakeNeo4j

client = TestClient(app)

STORY = "Chị Lan ở số 12 đường Thử gọi điện kể lại toàn bộ sự việc"
REPORTER_KEY = "ma-nguoi-to-cao"


def _phone(number):
    return f"09000006{number:02d}"


@pytest.fixture
def graph(monkeypatch):
    fake = FakeNeo4j()
    monkeypatch.setattr(graph_endpoint, "get_neo4j_driver", lambda: fake)
    return fake


def test_the_public_graph_shows_neither_the_reporter_nor_the_story(graph):
    phones = [graph.node("PhoneNumber", _phone(n)) for n in (1, 2, 3)]
    approved = graph.node("ScamReport", "r-1", status="APPROVED", title=STORY, incident_type="DEPOSIT_SCAM")
    rejected = graph.node("ScamReport", "r-2", status="REJECTED", title=STORY, incident_type="DEPOSIT_SCAM")
    graph.link(approved, "TARGETS_PHONE", phones[0])
    graph.link(approved, "TARGETS_PHONE", phones[1])
    graph.link(rejected, "TARGETS_PHONE", phones[2])
    graph.link(phones[0], "SHARED_CONTACT", phones[2])
    graph.link(graph.node("Reporter", REPORTER_KEY), "SUBMITTED", approved)
    res = client.get("/api/v1/graph/entity-tree", params={"entity_value": _phone(1), "max_depth": 5})
    elements = res.json()["data"]["elements"]
    labels = {node["data"]["label"] for node in elements["nodes"]}
    assert labels == {_phone(1), _phone(2), _phone(3), "Tố cáo đã duyệt (Lừa cọc)"}
    assert len(elements["edges"]) == 3
    assert STORY not in res.text and REPORTER_KEY not in res.text


def test_the_graph_screen_uses_reports_approved_here_when_there_is_no_graph(monkeypatch):
    def _approval(code, phone, account, image):
        payload = {
            "report_id": code,
            "entity_type": "phone_number",
            "entity_value": phone,
            "related_entities": [{"entity_type": "bank_account", "entity_value": account}],
            "incident_type": "TASK_SCAM",
            "description": STORY,
            "status": "APPROVED",
            "evidence_phash": image,
        }
        return {"type": "REPORT_APPROVAL", "payload": payload, "sync_status": "SYNCED"}

    queue = {
        "r-1": _approval("r-1", _phone(1), "190000000601", "00ff00ff00ff00ff"),
        "r-2": _approval("r-2", _phone(2), "190000000602", "00ff00ff00ff00ff"),
        "r-3": _approval("r-3", _phone(3), "190000000603", "ff00ff00ff00ff00"),
    }
    monkeypatch.setattr(OutboxSyncService, "OUTBOX_QUEUE", queue)

    def _labels(depth):
        res = client.get("/api/v1/graph/entity-tree", params={"entity_value": _phone(1), "max_depth": depth})
        assert STORY not in res.text and "r-1" not in res.text
        return {node["data"]["label"] for node in res.json()["data"]["elements"]["nodes"]}

    assert _labels(1) == {_phone(1), "Tố cáo đã duyệt (Việc nhẹ lương cao)"}
    assert _labels(2) == _labels(1) | {"190000000601", "Ảnh bằng chứng"}
    assert _phone(2) in _labels(4) and _phone(3) not in _labels(5)
