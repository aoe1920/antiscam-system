import pytest

from backend.app.api.v1.endpoints.auth import USER_STORE
from backend.app.api.v1.endpoints.family import INVITE_NOTICES
from backend.app.api.v1.endpoints.graph import SUBGRAPH_CACHE
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.api.v1.endpoints.sos import REGIONAL_ALERTS
from backend.app.core.security import hash_password
from backend.app.services.family_service import family_service
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import OutboxSyncService


@pytest.fixture(autouse=True)
def fresh_invite_limits():
    family_service.recent_invites.clear()
    INVITE_NOTICES.clear()


@pytest.fixture(autouse=True)
def forget_scam_images():
    """A plain test picture approved in one test must not make a plain picture in another one a scam."""
    before = list(OutboxSyncService.APPROVED_PHASHES)
    yield
    OutboxSyncService.APPROVED_PHASHES[:] = before


@pytest.fixture(autouse=True, scope="session")
def seed_isolated_test_fixtures():
    USER_STORE["0912345678"] = {
        "user_id": "usr-test-001",
        "full_name": "Test User",
        "phone": "0912345678",
        "email": "user@test.local",
        "hashed_password": hash_password("Password123@"),
        "role": "user",
        "status": "active",
        "suspended_until": None,
        "created_at": "2026-11-06T08:00:00Z",
    }
    USER_STORE["0900000001"] = {
        "user_id": "usr-test-admin",
        "full_name": "Test Admin",
        "phone": "0900000001",
        "email": "admin@test.local",
        "hashed_password": hash_password("Admin123@"),
        "role": "admin",
        "status": "active",
        "suspended_until": None,
        "created_at": "2026-11-01T08:00:00Z",
    }

    GraphService.register_offline("0987654321", 1, "Báo cáo lừa đảo kiểm thử k=1")
    GraphService.register_offline("0912345678", 1, "Test authority impersonation k=1")
    GraphService.register_offline("1029384756", 1, "Test scam bank account k=1")
    GraphService.register_offline("9876543210", 1, "Test task scam account k=1")
    GraphService.register_offline("0909112233", 2, "Test linked burner SIM k=2")
    GraphService.register_offline("1903678912", 2, "Test intermediary account k=2")
    GraphService.register_offline("0701234567", 3, "Test ring entity k=3")

    SUBGRAPH_CACHE["1029384756"] = {
        "nodes": [
            {"data": {"id": "acc_1029384756", "label": "STK: 1029384756", "type": "BankAccount", "is_violation": True}},
            {"data": {"id": "phone_0987654321", "label": "SĐT: 0987654321", "type": "PhoneNumber", "is_violation": True}},
            {"data": {"id": "report_001", "label": "Báo cáo #001", "type": "ScamReport", "is_violation": True}},
        ],
        "edges": [
            {"data": {"id": "e1", "source": "phone_0987654321", "target": "acc_1029384756", "label": "USED_TO_RECEIVE"}},
            {"data": {"id": "e2", "source": "report_001", "target": "acc_1029384756", "label": "TARGETS_ACCOUNT"}},
        ],
    }

    if "a1b2c3d4e5f60718" not in OutboxSyncService.APPROVED_PHASHES:
        OutboxSyncService.APPROVED_PHASHES.append("a1b2c3d4e5f60718")

    REPORT_STORE.append(
        {
            "report_id": "rep_demo_001",
            "entity_type": "bank_account",
            "entity_value": "1029384756",
            "incident_type": "DEPOSIT_SCAM",
            "description": "Test deposit scam fixture",
            "status": "VERIFIED",
            "evidence_phash": "a1b2c3d4e5f60718",
            "created_at": "2026-11-05T14:20:00Z",
        }
    )

    REGIONAL_ALERTS.append(
        {
            "id": "rep_102",
            "title": "Test regional alert fixture",
            "lat": 10.762622,
            "lng": 106.682333,
            "reported_at": "2026-11-05T14:20:00Z",
            "risk_level": "CRITICAL",
        }
    )
    yield
