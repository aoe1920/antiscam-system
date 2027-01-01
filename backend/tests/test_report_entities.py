from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api.v1.endpoints import admin, disputes, verification
from backend.app.api.v1.endpoints.disputes import DISPUTE_STORE
from backend.app.api.v1.endpoints.report_entities import suggested_entities
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.api.v1.endpoints.sos import REGIONAL_ALERTS
from backend.app.core import pg_store
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.report_entity_store import ReportEntityStore
from backend.app.core.runtime_infra import HotLookupCache
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import graph_service, repositories
from backend.app.services.graph_service import GraphService
from backend.app.services.report_entities import reporter_hash
from backend.app.services.repositories import OutboxSyncService
from backend.app.services.verification_service import VerificationService
from backend.tests.fake_neo4j import FakeNeo4j
from backend.tests.fake_postgres import FakePostgres

client = TestClient(app)

PHONE, ACCOUNT, SITE = "0900000511", "190000000511", "nha-tro-kiem-thu.vn"
A, B, LINK = ("phone_number", PHONE), ("bank_account", ACCOUNT), ("domain", SITE)
REPORTER = "0900000599"
STORY = f"Số {PHONE} gọi bảo chuyển tiền vào số tài khoản {ACCOUNT}, rồi gửi trang https://www.{SITE}/dang-nhap"
STORES = (REPORT_STORE, DISPUTE_STORE, REGIONAL_ALERTS, OutboxSyncService.APPROVED_PHASHES)


@pytest.fixture(autouse=True)
def memory(monkeypatch):
    before = [list(store) for store in STORES]
    monkeypatch.setattr(OutboxSyncService, "OUTBOX_QUEUE", {})
    monkeypatch.setattr(GraphService, "OFFLINE_REGISTRY", {})
    _restart()
    yield
    HotLookupCache.clear()
    for store, content in zip(STORES, before):
        store[:] = content


@pytest.fixture
def graph(monkeypatch):
    fake = FakeNeo4j()
    for module in (admin, disputes, verification):
        monkeypatch.setattr(module, "get_neo4j_driver", lambda: fake)
    for module in (repositories, graph_service):
        monkeypatch.setattr(module, "is_neo4j_configured", lambda: True)
    return fake


def _use(monkeypatch, database):
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://test"))
    monkeypatch.setattr(pg_store.PgConnectionPool, "connect", database.connect)
    monkeypatch.setattr(pg_store.PgConnectionPool, "connection", database.connect)
    return database


@pytest.fixture
def database(monkeypatch):
    return _use(monkeypatch, FakePostgres())


@pytest.fixture
def old_database(monkeypatch):
    return _use(monkeypatch, FakePostgres(with_report_entities=False))


def _restart():
    for store in STORES:
        store.clear()
    OutboxSyncService.OUTBOX_QUEUE.clear()
    GraphService.OFFLINE_REGISTRY.clear()
    HotLookupCache.clear()


def _png(color):
    image = BytesIO()
    Image.effect_noise((64, 64), color).convert("RGB").save(image, format="PNG")
    return image.getvalue()


def _submit(entity=A, description=STORY, image=None, reporter=REPORTER):
    res = client.post(
        "/api/v1/reports/submit",
        data={
            "entity_type": entity[0],
            "entity_value": entity[1],
            "incident_type": "DEPOSIT_SCAM",
            "description": description,
            "reporter_id": reporter,
        },
        files={"evidence_image": ("a.png", image or _png(40), "image/png")},
    )
    assert res.status_code == 201
    return res.json()["data"]["report_id"]


def _moderate(report_id, confirmed=None, decision="APPROVED"):
    body = {"decision": decision}
    if confirmed is not None:
        body["confirmed_entities"] = [{"entity_type": kind, "entity_value": value} for kind, value in confirmed]
    return client.post(f"/api/v1/admin/reports/{report_id}/moderate", json=body)


def _approve(report_id, confirmed=None):
    res = _moderate(report_id, confirmed)
    assert res.status_code == 200, res.json()
    return res.json()["data"]


def _accept_dispute(report_id):
    from backend.tests.photos import id_photos
    dispute = client.post(
        "/api/v1/disputes/submit",
        data={
            "report_id": report_id,
            "applicant_name": "Người Khiếu Nại",
            "applicant_phone": "0900000598",
            "citizen_id": "000000000000",
            "reason": "Đây là số của tôi, đề nghị gỡ cảnh báo",
        },
        files=id_photos(),
    ).json()["data"]
    res = client.post(f"/api/v1/admin/disputes/{dispute['dispute_id']}/resolve", json={"decision": "ACCEPTED"})
    assert res.status_code == 200


def _retry(**params):
    return client.post("/api/v1/admin/outbox/retry", params=params).json()


def _level(entity):
    if entity[0] == "domain":
        return client.post("/api/v1/verify/url", json={"url": f"https://{entity[1]}/"}).json()["data"]["risk_level"]
    res = client.post("/api/v1/verify/entity", json={"entity_type": entity[0], "value": entity[1]})
    return res.json()["data"]["risk_level"]


def _listed(report_id):
    headers = {"Authorization": f"Bearer {create_access_token({'sub': 'qt', 'phone': '0900000001', 'role': 'admin'})}"}
    rows = client.get("/api/v1/reports", headers=headers).json()["data"]
    return next(row for row in rows if row["report_id"] == report_id)


def _pairs(items):
    return [(item["entity_type"], item["entity_value"]) for item in items]


@pytest.fixture(params=["memory", "database", "graph", "graph after restart"])
def storage(request, monkeypatch):
    if request.param == "database":
        request.getfixturevalue("database")
    if request.param.startswith("graph"):
        request.getfixturevalue("graph")
    return request.param


def _settle(storage):
    if storage == "graph after restart":
        _restart()


def test_every_confirmed_entity_is_dangerous(storage):
    report_id = _submit()
    assert (_level(A), _level(B)) == ("SAFE", "SAFE")
    assert _pairs(_approve(report_id, [A, B])["confirmed_entities"]) == [A, B]
    _settle(storage)
    assert (_level(A), _level(B)) == ("CRITICAL", "CRITICAL")


def test_an_entity_left_out_is_not_affected(storage):
    report_id = _submit()
    _approve(report_id, [A])
    _settle(storage)
    assert (_level(A), _level(B)) == ("CRITICAL", "SAFE")


def test_leaving_the_list_out_uses_the_main_entity_only(storage):
    data = _approve(_submit())
    assert _pairs(data["confirmed_entities"]) == [A]
    _settle(storage)
    assert (_level(A), _level(B)) == ("CRITICAL", "SAFE")


def test_the_server_suggests_what_the_description_names(database):
    report_id = _submit()
    row = _listed(report_id)
    assert _pairs(row["suggested_entities"]) == [B, LINK]
    assert row["related_entities"] == []
    _approve(report_id, [A, B])
    assert _pairs(_listed(report_id)["related_entities"]) == [B]


def test_a_confirmed_link_is_dangerous(storage):
    _approve(_submit(), [A, LINK])
    _settle(storage)
    assert _level(LINK) == "CRITICAL"


@pytest.mark.parametrize("hotline", ["1900545413", "0692342593", "+84692342593", "0692 342 593"])
def test_official_numbers_are_not_suggested(hotline):
    report = {"entity_type": "phone_number", "entity_value": PHONE, "description": f"Tự xưng {hotline}, đòi {ACCOUNT}"}
    assert _pairs(suggested_entities(report)) == [B]


def test_official_sites_are_not_suggested():
    report = {"entity_type": "phone_number", "entity_value": PHONE, "description": "Giả https://vietcombank.com.vn/tin"}
    assert suggested_entities(report) == []


@pytest.mark.parametrize(
    "official",
    [
        ("phone_number", "1900545413"),
        ("phone_number", "0692342593"),
        ("phone_number", "+84 692 342 593"),
        ("bank_account", "1900545413"),
        ("domain", "https://www.vietcombank.com.vn/"),
    ],
)
def test_official_entities_cannot_be_confirmed(official):
    report_id = _submit()
    res = _moderate(report_id, [A, official])
    assert (res.status_code, res.json()["detail"]["code"]) == (400, "OFFICIAL_ENTITY")
    assert _listed(report_id)["status"] == "PENDING_VERIFICATION"
    assert (_level(A), GraphService.OFFLINE_REGISTRY) == ("SAFE", {})


@pytest.mark.parametrize("value", list(VerificationService.OFFICIAL_HOTLINES))
def test_every_number_in_the_directory_is_official(value):
    report = {"entity_type": "phone_number", "entity_value": PHONE, "description": f"Gọi từ số tài khoản {value} nhé"}
    assert suggested_entities(report) == []


def test_a_report_on_an_official_number_cannot_be_approved():
    res = _moderate(_submit(("phone_number", "0692342593")))
    assert (res.status_code, res.json()["detail"]["code"]) == (400, "OFFICIAL_ENTITY")
    assert _level(("phone_number", "0692342593")) == "SAFE"


@pytest.mark.parametrize(
    "confirmed, code",
    [([B], "MAIN_ENTITY_REQUIRED"), ([], "MAIN_ENTITY_REQUIRED"), ([A, ("phone_number", "12")], "INVALID_PHONE_NUMBER")],
)
def test_a_list_that_cannot_be_used_changes_nothing(graph, confirmed, code):
    report_id = _submit()
    res = _moderate(report_id, confirmed)
    assert (res.status_code, res.json()["detail"]["code"]) == (400, code)
    assert graph.count() == (0, 0)
    assert _level(A) == "SAFE"


def test_a_rejected_report_puts_nothing_in_the_graph(graph, database):
    report_id = _submit()
    assert _moderate(report_id, [A, B], "REJECTED").status_code == 200
    assert _retry(force_all=True)["data"]["retried_count"] == 0
    assert graph.count() == (0, 0)
    assert database.rows("SELECT * FROM report_entities") == []
    assert (_level(A), _level(B)) == ("SAFE", "SAFE")


@pytest.mark.parametrize("restarted", [False, True])
def test_a_dispute_clears_each_entity_no_other_report_names(graph, database, restarted):
    disputed = _submit()
    _approve(disputed, [A, B, LINK])
    _approve(_submit(B, "Lừa chuyển khoản đặt cọc phòng trọ"))
    if restarted:
        _restart()
    _accept_dispute(disputed)
    assert (_level(A), _level(B), _level(LINK)) == ("SAFE", "CRITICAL", "SAFE")
    _restart()
    assert (_level(A), _level(B), _level(LINK)) == ("SAFE", "CRITICAL", "SAFE")


def test_an_entity_confirmed_in_two_reports_stays_until_both_are_cleared(storage):
    first, second = _submit(), _submit(LINK, "Trang này đòi nạp tiền trước")
    _approve(first, [A, B])
    _approve(second, [LINK, B])
    _accept_dispute(first)
    assert (_level(A), _level(B)) == ("SAFE", "CRITICAL")
    _accept_dispute(second)
    _settle(storage)
    assert (_level(LINK), _level(B)) == ("SAFE", "SAFE")


def test_approving_or_syncing_again_adds_nothing(graph, database):
    report_id = _submit()
    _approve(report_id, [A, B, LINK])
    size = graph.count()
    assert len(graph.of("ScamReport")) == 1
    _approve(report_id, [A, B, LINK])
    _approve(report_id)
    for _ in range(2):
        assert _retry(force_all=True)["data"]["synced_count"] == 1
    assert graph.count() == size
    assert database.rows("SELECT entity_value FROM report_entities ORDER BY 1") == [(ACCOUNT,), (SITE,)]


def test_a_new_list_replaces_the_old_one(graph, database):
    report_id = _submit()
    _approve(report_id, [A, B])
    _approve(report_id, [A, LINK])
    assert (_level(A), _level(B), _level(LINK)) == ("CRITICAL", "SAFE", "CRITICAL")
    _restart()
    assert (_level(A), _level(B), _level(LINK)) == ("CRITICAL", "SAFE", "CRITICAL")


def test_an_outage_of_the_graph_keeps_every_entity_flagged_and_syncs_later(graph, database):
    graph.up = False
    report_id = _submit()
    assert _approve(report_id, [A, B, LINK])["sync_status"] == "FAILED"
    _restart()
    assert (_level(A), _level(B), _level(LINK)) == ("CRITICAL", "CRITICAL", "CRITICAL")

    graph.up = True
    _restart()
    assert _retry()["data"]["synced_count"] == 1
    linked = {(end.label, end["value"]) for start, _, end in graph.edges if start.label == "ScamReport"}
    assert linked >= {("PhoneNumber", PHONE), ("BankAccount", ACCOUNT), ("Domain", SITE)}
    assert _retry()["data"]["retried_count"] == 0


def test_a_report_waits_when_its_related_entities_cannot_be_read(graph, database, monkeypatch):
    graph.up = False
    _approve(_submit(), [A, B])
    _restart()
    graph.up = True

    def _lost(cur):
        raise ConnectionError("lost")

    monkeypatch.setattr(ReportEntityStore, "ready", _lost)
    assert _retry()["data"]["retried_count"] == 0
    assert graph.count() == (0, 0)


def test_before_the_new_table_exists_one_entity_works_and_more_are_refused(old_database, graph):
    report_id = _submit()
    res = _moderate(report_id, [A, B])
    assert (res.status_code, res.json()["detail"]["code"]) == (503, "RELATED_ENTITIES_NOT_READY")
    assert old_database.rows("SELECT status FROM scam_reports") == [("PENDING",)]
    assert graph.count() == (0, 0)

    _approve(report_id, [A])
    _restart()
    assert _level(A) == "CRITICAL"
    assert _pairs(_listed(report_id)["suggested_entities"]) == [B, LINK]
    _accept_dispute(report_id)
    assert _level(A) == "SAFE"


def test_reports_stored_before_the_new_table_are_still_read_and_synced(old_database, graph):
    graph.up = False
    report_id = _submit()
    _approve(report_id)
    old_database.run_report_entities_sql()
    old_database.run_report_entities_sql()
    _restart()
    graph.up = True
    assert _listed(report_id)["related_entities"] == []
    assert _retry(force_all=True)["data"]["synced_count"] == 1
    assert _level(A) == "CRITICAL"


def test_two_reports_with_the_same_image_meet_at_the_image(graph):
    picture = _png(90)
    _approve(_submit(A, image=picture))
    _approve(_submit(B, "Đòi đặt cọc giữ phòng", image=picture))
    (image,) = graph.of("ImageHash")
    assert len({start["report_id"] for start, relation, end in graph.edges if end is image}) == 2


def test_the_reporter_is_stored_as_a_code_that_needs_the_server_key(graph, database, monkeypatch):
    report_id = _submit()
    _approve(report_id, [A, B])
    (stored,) = graph.of("Reporter")
    assert len(stored["key"]) == 64
    assert database.rows("SELECT reporter_hash FROM scam_reports") == [(stored["key"],)]
    assert REPORTER not in repr(list(graph.nodes.values()))
    assert reporter_hash({"reporter_id": "+84" + REPORTER[1:]}) == stored["key"]
    monkeypatch.setattr("backend.app.services.report_entities.settings.SECRET_KEY", "mot-khoa-khac-de-kiem-thu")
    assert reporter_hash({"reporter_id": REPORTER}) != stored["key"]


def test_a_visitor_without_an_account_gets_no_reporter_node(graph):
    _approve(_submit(reporter=""))
    assert graph.of("Reporter") == []


def test_the_reporter_code_survives_a_restart(graph, database):
    graph.up = False
    _approve(_submit())
    _restart()
    graph.up = True
    _retry()
    assert [node["key"] for node in graph.of("Reporter")] == [reporter_hash({"reporter_id": REPORTER})]


def test_public_answers_never_show_the_reporter(graph, database):
    report_id = _submit()
    _approve(report_id, [A, B, LINK])
    code = reporter_hash({"reporter_id": REPORTER})
    for restarted in (False, True):
        if restarted:
            _restart()
        answers = [
            client.post("/api/v1/verify/entity", json={"entity_type": A[0], "value": PHONE}),
            client.post("/api/v1/verify/post", json={"content": STORY}),
            client.post("/api/v1/verify/url", json={"url": f"https://{SITE}"}),
            client.get("/api/v1/graph/entity-tree", params={"entity_value": PHONE, "max_depth": 5}),
        ]
        for answer in answers:
            assert answer.status_code == 200
            assert REPORTER not in answer.text and code not in answer.text
    assert code not in str(_listed(report_id))


def test_approved_images_are_recognised_after_a_restart(database):
    picture = _png(70)
    _approve(_submit(image=picture))
    _restart()
    res = client.post("/api/v1/verify/image-phash", files={"image": ("b.png", picture, "image/png")})
    assert res.json()["data"]["is_duplicate_scam_image"] is True


def test_an_image_stays_known_while_another_approved_report_uses_it():
    picture = _png(70)
    first, second = _submit(A, image=picture), _submit(B, "Đòi đặt cọc giữ phòng", image=picture)
    _approve(first)
    _approve(second)
    _accept_dispute(first)
    res = client.post("/api/v1/verify/image-phash", files={"image": ("b.png", picture, "image/png")})
    assert res.json()["data"]["is_duplicate_scam_image"] is True
