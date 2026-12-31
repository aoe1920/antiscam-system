import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import verification
from backend.app.core.runtime_infra import HotLookupCache
from backend.app.main import app
from backend.app.services import graph_service
from backend.app.services.graph_service import GraphService
from backend.tests.fake_neo4j import FakeNeo4j

client = TestClient(app)

STORY = "Chị Lan ở số 12 đường Thử gọi điện kể lại toàn bộ sự việc"
REPORTER_KEY = "ma-nguoi-to-cao"


def _phone(number):
    return f"09000006{number:02d}"


@pytest.fixture
def graph(monkeypatch):
    fake = FakeNeo4j()
    monkeypatch.setattr(verification, "get_neo4j_driver", lambda: fake)
    monkeypatch.setattr(graph_service, "is_neo4j_configured", lambda: True)
    monkeypatch.setattr(GraphService, "OFFLINE_REGISTRY", {})
    HotLookupCache.clear()
    yield fake
    HotLookupCache.clear()


def _report(graph, code, *phones, status="APPROVED", reporter=REPORTER_KEY):
    report = graph.node("ScamReport", code, status=status, title=STORY, incident_type="DEPOSIT_SCAM")
    for phone in phones:
        graph.link(report, "TARGETS_PHONE", graph.node("PhoneNumber", phone))
    if reporter:
        graph.link(graph.node("Reporter", reporter), "SUBMITTED", report)
    return report


def _chain(graph, *phones, relation="SHARED_CONTACT"):
    for left, right in zip(phones, phones[1:]):
        graph.link(graph.node("PhoneNumber", left), relation, graph.node("PhoneNumber", right))


def _check(phone):
    res = client.post("/api/v1/verify/entity", json={"entity_type": "phone_number", "value": phone})
    assert res.status_code == 200
    return res.json()["data"]


def test_an_entity_named_in_a_report_gets_the_path_to_it(graph):
    _report(graph, "r-1", _phone(1), _phone(2))
    result = _check(_phone(2))
    assert result["graph_path"] == {
        "steps": 1,
        "nodes": [
            {"id": "n0", "type": "phone_number", "label": _phone(2), "incident_type": None, "incident_label": None},
            {
                "id": "n1",
                "type": "report",
                "label": "Tố cáo đã duyệt",
                "incident_type": "DEPOSIT_SCAM",
                "incident_label": "Lừa cọc",
            },
        ],
        "edges": [{"source": "n0", "target": "n1", "label": "Bị nêu trong tố cáo"}],
    }
    assert result["graph_note"] is None


@pytest.mark.parametrize("steps, score", [(1, 15.0), (2, 56.0), (3, 68.0)])
def test_one_to_three_steps_from_a_report_is_dangerous(graph, steps, score):
    phones = [_phone(n) for n in range(steps)]
    _report(graph, "r-1", phones[0])
    _chain(graph, *phones)
    result = _check(phones[-1])
    assert (result["risk_level"], result["graph_depth"], result["credit_score"]) == ("CRITICAL", steps, score)
    path = result["graph_path"]
    assert path["steps"] == len(path["edges"]) == len(path["nodes"]) - 1 == steps
    assert [node["label"] for node in path["nodes"]] == [*reversed(phones), "Tố cáo đã duyệt"]


def test_four_steps_from_a_report_is_not_flagged(graph):
    phones = [_phone(n) for n in range(4)]
    _report(graph, "r-1", phones[0])
    _chain(graph, *phones)
    result = _check(phones[-1])
    assert (result["risk_level"], result["graph_depth"], result["graph_path"]) == ("SAFE", 0, None)


def test_the_shortest_of_several_paths_is_returned(graph):
    _report(graph, "r-far", _phone(1))
    _chain(graph, _phone(1), _phone(2), _phone(9))
    _report(graph, "r-near", _phone(3))
    _chain(graph, _phone(3), _phone(9))
    path = _check(_phone(9))["graph_path"]
    assert path["steps"] == 2
    assert [node["label"] for node in path["nodes"][:-1]] == [_phone(9), _phone(3)]


@pytest.mark.parametrize("status", ["PENDING", "REJECTED", "DISPUTED_CLEARED"])
def test_reports_that_are_not_approved_never_count(graph, status):
    _report(graph, "r-1", _phone(1), status=status)
    assert _check(_phone(1))["risk_level"] == "SAFE"


@pytest.mark.parametrize("status", ["PENDING", "REJECTED", "DISPUTED_CLEARED"])
def test_a_path_through_a_report_that_is_not_approved_does_not_count(graph, status):
    left = _report(graph, "r-1", _phone(1), status=status)
    right = _report(graph, "r-2", _phone(2))
    image = graph.node("ImageHash", "00ff00ff00ff00ff")
    graph.link(left, "CONTAINS_IMAGE", image)
    graph.link(right, "CONTAINS_IMAGE", image)
    assert _check(_phone(1))["risk_level"] == "SAFE"
    assert _check(_phone(2))["risk_level"] == "CRITICAL"

    left["status"] = "APPROVED"
    HotLookupCache.clear()
    assert _check(_phone(1))["risk_level"] == "CRITICAL"


def test_sharing_only_the_reporter_is_not_a_link(graph):
    _report(graph, "r-1", _phone(1), status="REJECTED")
    _report(graph, "r-2", _phone(2))
    assert _check(_phone(1))["risk_level"] == "SAFE"
    lone = graph.node("PhoneNumber", _phone(3))
    graph.link(graph.node("Reporter", REPORTER_KEY), "SHARED_CONTACT", lone)
    assert _check(_phone(3))["risk_level"] == "SAFE"


def test_a_path_shows_neither_the_reporter_nor_the_story(graph):
    _report(graph, "r-1", _phone(1))
    _chain(graph, _phone(1), _phone(2))
    text = str(_check(_phone(2))["graph_path"])
    assert STORY not in text and REPORTER_KEY not in text and "r-1" not in text


@pytest.mark.parametrize("connected", [True, False])
def test_an_unreachable_graph_still_answers_and_says_so(graph, monkeypatch, connected):
    graph.up = False
    if not connected:
        monkeypatch.setattr(verification, "get_neo4j_driver", lambda: None)
    result = _check(_phone(1))
    assert (result["risk_level"], result["credit_score"]) == ("SAFE", 100.0)
    assert "chưa xem được các mối liên kết" in result["graph_note"]

    link = client.post("/api/v1/verify/url", json={"url": "https://nha-tro-kiem-thu.vn"}).json()["data"]
    post = client.post("/api/v1/verify/post", json={"content": f"Gọi {_phone(1)} nhé"}).json()["data"]
    assert link["graph_note"] == post["graph_note"] == result["graph_note"]


def test_a_flagged_number_keeps_the_note_while_the_graph_is_down(graph, monkeypatch):
    graph.up = False
    monkeypatch.setattr(
        "backend.app.core.pg_store.SupabasePgStore.find_blacklisted_entity",
        classmethod(lambda cls, value: "Nằm trong danh sách đã bị tố cáo"),
    )
    for _ in range(2):
        result = _check(_phone(1))
        assert result["risk_level"] == "CRITICAL"
        assert result["graph_note"] is not None and result["graph_path"] is None


def test_a_path_found_once_is_remembered_whole(graph):
    _report(graph, "r-1", _phone(1))
    first = _check(_phone(1))
    graph.up = False
    assert _check(_phone(1)) == first


@pytest.mark.parametrize("form", ["nha-tro-kiem-thu.vn", "www.nha-tro-kiem-thu.vn"])
@pytest.mark.parametrize("stored", ["nha-tro-kiem-thu.vn", "www.nha-tro-kiem-thu.vn"])
def test_a_reported_site_is_found_with_or_without_www(graph, form, stored):
    report = _report(graph, "r-1")
    graph.link(report, "TARGETS_DOMAIN", graph.node("Domain", stored))
    result = client.post("/api/v1/verify/url", json={"url": f"https://{form}/nap-tien"}).json()["data"]
    assert (result["risk_level"], result["is_malicious"], result["graph_path"]["steps"]) == ("CRITICAL", True, 1)
    post = client.post("/api/v1/verify/post", json={"content": f"Vào https://{form}/a xem phòng"}).json()["data"]
    assert (post["risk_level"], post["graph_depth"]) == ("CRITICAL", 1)


def test_an_official_site_is_never_flagged_by_the_graph(graph):
    report = _report(graph, "r-1")
    graph.link(report, "TARGETS_DOMAIN", graph.node("Domain", "vietcombank.com.vn"))
    result = client.post("/api/v1/verify/url", json={"url": "https://vietcombank.com.vn"}).json()["data"]
    assert (result["risk_level"], result["is_whitelisted"]) == ("SAFE", True)
