from io import BytesIO

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api.v1.endpoints.report_entities import (
    ReportEntityInput,
    confirmed_related_entities,
    suggested_entities,
)
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import storage_service
from backend.app.services.repositories import AuditRepository

client = TestClient(app)


def _token(user_id: str, phone: str, role: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': user_id, 'phone': phone, 'role': role})}"}


def test_a_link_shortener_is_never_suggested_or_confirmed():
    report = {
        "entity_type": "phone_number",
        "entity_value": "0911222444",
        "description": "Nhắn tin bảo bấm https://bit.ly/lua-dao-1 và http://nhan-qua.top/x để nhận quà",
    }
    assert suggested_entities(report) == [{"entity_type": "domain", "entity_value": "nhan-qua.top"}]
    main = ReportEntityInput(entity_type="phone_number", entity_value="0911222444")
    with pytest.raises(HTTPException) as refused:
        confirmed_related_entities(report, [main, ReportEntityInput(entity_type="domain", entity_value="https://bit.ly/a")])
    assert refused.value.detail["code"] == "SHARED_DOMAIN"
    with pytest.raises(HTTPException) as refused:
        confirmed_related_entities({**report, "entity_type": "domain", "entity_value": "bit.ly"}, None)
    assert refused.value.detail["code"] == "SHARED_DOMAIN"


def test_searching_and_paging_history_needs_the_owner_to_sign_in():
    mine = {"user_id": "0912345678"}
    assert client.get("/api/v1/verify/history", params=mine).status_code == 200
    for extra in ({"q": "0987"}, {"cursor": "2026-12-31T00:00:00+00:00|00000000-0000-0000-0000-000000000000"}):
        assert client.get("/api/v1/verify/history", params={**mine, **extra}).status_code == 401
        signed_in = client.get(
            "/api/v1/verify/history", params={**mine, **extra}, headers=_token("usr-test-001", "0912345678", "user")
        )
        assert signed_in.status_code == 200


def test_domain_changes_are_logged_under_the_real_administrator():
    admin = _token("usr-test-admin", "0900000001", "admin")
    saved = client.post("/api/v1/admin/official-domains", headers=admin, json={"domain": "truong-thu-nghiem.edu.vn"})
    assert saved.status_code == 200
    assert AuditRepository.LOGS[0]["action"] == "ADD_OFFICIAL_DOMAIN"
    assert AuditRepository.LOGS[0]["actor_id"] == "usr-test-admin"


def test_photos_are_redrawn_in_one_thread_and_keep_their_direction(monkeypatch):
    raw = BytesIO()
    exif = Image.Exif()
    exif[0x0112] = 6
    Image.new("RGB", (4000, 3000), "white").save(raw, "JPEG", exif=exif)
    threads = set()
    redraw = storage_service._redraw

    def watched(content: bytes) -> bytes:
        import threading

        threads.add(threading.current_thread().name)
        return redraw(content)

    monkeypatch.setattr(storage_service, "_redraw", watched)
    photos = [storage_service.clean_photo(raw.getvalue()) for _ in range(3)]
    assert threads == {"sg-photo_0"}
    with Image.open(BytesIO(photos[0])) as image:
        assert image.height > image.width
        assert max(image.size) <= storage_service.PrivateDocumentStore.MAX_SIDE
