import json
import time
from datetime import datetime, timedelta, timezone
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.api.v1.endpoints.disputes import DISPUTE_STORE
from backend.app.api.v1.endpoints.reports import REPORT_STORE
from backend.app.core.config import settings
from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import dispute_service, storage_service
from backend.app.services.repositories import AuditRepository
from backend.app.services.storage_service import PrivateDocumentStore, clean_photo
from backend.tests.photos import id_photos, photo

client = TestClient(app)
REPORT = "rep_giay_to"
ADMIN = {"Authorization": f"Bearer {create_access_token({'sub': 'adm', 'phone': '0900000001', 'role': 'admin'})}"}
FIELDS = {
    "report_id": REPORT,
    "applicant_name": "Người Khiếu Nại",
    "applicant_phone": "0900000612",
    "citizen_id": "000000000000",
    "reason": "Số này là của tôi, bị báo nhầm",
}


@pytest.fixture(autouse=True)
def stores(monkeypatch):
    reports, disputes, logs = list(REPORT_STORE), list(DISPUTE_STORE), list(AuditRepository.LOGS)
    DISPUTE_STORE.clear()
    PrivateDocumentStore.LOCAL.clear()
    monkeypatch.setattr(PrivateDocumentStore, "_private_until", 0.0)
    monkeypatch.setattr(dispute_service, "_next_purge", 0.0)
    REPORT_STORE.insert(
        0,
        {
            "report_id": REPORT,
            "entity_type": "phone_number",
            "entity_value": "0900000613",
            "incident_type": "PHISHING",
            "description": "Gọi điện giả danh",
            "status": "PENDING_VERIFICATION",
        },
    )
    yield
    REPORT_STORE[:], DISPUTE_STORE[:], AuditRepository.LOGS[:] = reports, disputes, logs
    PrivateDocumentStore.LOCAL.clear()


class _Bucket:
    """Answers like the storage service of Supabase."""

    def __init__(self, public=False, fail_at=None):
        self.public, self.fail_at = public, fail_at
        self.objects, self.calls = {}, []

    def __call__(self, request, timeout):
        assert timeout
        path = request.full_url.split("/storage/v1", 1)[1]
        self.calls.append((request.get_method(), path, request.data))
        if request.get_method() == "POST" and len([c for c in self.calls if c[0] == "POST"]) == self.fail_at:
            raise TimeoutError("too slow")
        if request.get_method() == "GET":
            return BytesIO(json.dumps({"id": "kho-thu", "public": self.public}).encode())
        if path.startswith("/object/sign/"):
            return BytesIO(json.dumps({"signedURL": f"{path}?token=ky-tam"}).encode())
        if request.get_method() == "DELETE":
            for name in json.loads(request.data)["prefixes"]:
                self.objects.pop(name, None)
            return BytesIO(b"[]")
        self.objects[path.split("/kho-thu/", 1)[1]] = request.data
        return BytesIO(b"{}")


@pytest.fixture
def bucket(monkeypatch):
    def use(**options):
        fake = _Bucket(**options)
        monkeypatch.setattr(settings, "SUPABASE_URL", "https://kho.test/rest/v1")
        monkeypatch.setattr(settings, "SUPABASE_KYC_BUCKET", "kho-thu")
        monkeypatch.setattr(PrivateDocumentStore, "credentials", classmethod(lambda cls: ("https://kho.test", "khoa")))
        monkeypatch.setattr(storage_service.urllib.request, "urlopen", fake)
        return fake

    return use


def _submit(fields=None, **photos):
    return client.post("/api/v1/disputes/submit", data={**FIELDS, **(fields or {})}, files=id_photos(**photos))


def _detail(res):
    return res.status_code, res.json()["detail"]["code"]


@pytest.mark.parametrize(
    "absent,words",
    [("citizen_id_front", "mặt trước"), ("citizen_id_back", "mặt sau")],
)
def test_a_missing_side_is_named_and_nothing_is_created(absent, words):
    res = _submit(**{absent: None})
    assert _detail(res) == (400, "DISPUTE_DOCUMENTS_REQUIRED")
    assert words in res.json()["detail"]["message"]
    assert DISPUTE_STORE == [] and not PrivateDocumentStore.LOCAL


def test_an_app_without_photo_fields_gets_a_message_it_can_show():
    res = client.post("/api/v1/disputes/submit", json=FIELDS)
    assert _detail(res) == (400, "DISPUTE_DOCUMENTS_REQUIRED")
    assert "cập nhật ứng dụng" in res.json()["detail"]["message"]
    assert res.json()["detail"]["missing"] == ["front", "back"]
    assert DISPUTE_STORE == []


@pytest.mark.parametrize("field,value", [("report_id", ""), ("applicant_name", "A"), ("reason", "ngắn"), ("citizen_id", "1")])
def test_a_wrong_field_is_named(field, value):
    res = _submit({field: value})
    assert _detail(res) == (422, "INVALID_DISPUTE")
    assert res.json()["detail"]["field"] == field


def test_photos_are_kept_under_random_names_and_the_answer_has_no_address():
    res = _submit(bank_confirmation=("xac-nhan.png", photo("PNG"), "image/png"))
    assert res.status_code == 201
    data = res.json()["data"]
    assert data["documents"] == ["front", "back", "bank"]
    paths = [DISPUTE_STORE[0][c] for c in dispute_service.DOCUMENTS.values()]
    assert all(p.startswith("disputes/") and p in PrivateDocumentStore.LOCAL for p in paths)
    assert not any(p in res.text for p in paths)
    assert "http" not in res.text


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_the_three_photo_types_are_accepted_whatever_the_file_name(fmt):
    assert _submit(citizen_id_front=("giay-to.txt", photo(fmt), "text/plain")).status_code == 201


@pytest.mark.parametrize(
    "content",
    [b"<html>khong phai anh</html>", photo("GIF"), photo("BMP"), photo("JPEG")[:80]],
    ids=["html", "gif", "bmp", "cut"],
)
def test_the_content_decides_not_the_file_name(content):
    res = _submit(citizen_id_back=("mat-sau.jpg", content, "image/jpeg"))
    assert _detail(res) == (400, "INVALID_IMAGE")
    assert DISPUTE_STORE == [] and not PrivateDocumentStore.LOCAL


def test_five_megabytes_is_the_limit():
    limit = 5 * 1024 * 1024
    picture = photo()
    assert _submit(citizen_id_front=("a.jpg", picture + b"\0" * (limit - len(picture)), "image/jpeg")).status_code == 201
    res = _submit(citizen_id_front=("a.jpg", picture + b"\0" * (limit - len(picture) + 1), "image/jpeg"))
    assert _detail(res) == (413, "IMAGE_TOO_LARGE")


def test_a_picture_with_too_many_pixels_is_refused(monkeypatch):
    monkeypatch.setattr(PrivateDocumentStore, "MAX_PIXELS", 1000)
    assert _detail(_submit()) == (400, "INVALID_IMAGE")


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_location_and_camera_data_are_removed(fmt):
    exif = Image.Exif()
    exif[0x010F] = "MayAnhThu"
    exif.get_ifd(0x8825).update({1: "N", 2: (10.0, 45.0, 30.0), 3: "E", 4: (106.0, 40.0, 1.0)})
    before = photo(fmt, exif=exif)
    assert Image.open(BytesIO(before)).getexif().get_ifd(0x8825)
    after = clean_photo(before)
    kept = Image.open(BytesIO(after))
    assert not kept.getexif() and "exif" not in kept.info
    assert b"MayAnhThu" not in after


def test_a_sideways_photo_is_turned_upright():
    exif = Image.Exif()
    exif[0x0112] = 6
    assert Image.open(BytesIO(clean_photo(photo(size=(60, 40), exif=exif)))).size == (40, 60)


def test_photos_go_to_the_private_bucket(bucket):
    store = bucket()
    assert _submit().status_code == 201
    assert sorted(store.objects) == sorted(DISPUTE_STORE[0][c] for c in ("citizen_id_front_url", "citizen_id_back_url"))
    assert not PrivateDocumentStore.LOCAL


def test_a_public_bucket_never_receives_a_photo(bucket):
    store = bucket(public=True)
    assert _detail(_submit()) == (503, "DOCUMENT_UPLOAD_FAILED")
    assert store.objects == {} and DISPUTE_STORE == []


@pytest.mark.parametrize("fail_at", [1, 2])
def test_a_failed_upload_creates_no_request_and_leaves_no_photo(bucket, fail_at):
    store = bucket(fail_at=fail_at)
    res = _submit()
    assert _detail(res) == (503, "DOCUMENT_UPLOAD_FAILED")
    assert store.objects == {} and DISPUTE_STORE == []
    assert "http" not in res.text


def test_a_live_server_without_storage_refuses_instead_of_pretending(monkeypatch):
    monkeypatch.setattr(settings, "APP_ENV", "production")
    assert _detail(_submit()) == (503, "DOCUMENT_UPLOAD_FAILED")
    assert DISPUTE_STORE == [] and not PrivateDocumentStore.LOCAL


def test_photos_are_removed_when_the_request_cannot_be_saved(bucket, monkeypatch):
    store = bucket()

    def _down(cls, record):
        assert len(store.objects) == 2
        raise StoreUnavailable()

    monkeypatch.setattr(SupabasePgStore, "insert_dispute", classmethod(_down))
    assert _detail(_submit()) == (503, "DATABASE_UNAVAILABLE")
    assert store.objects == {} and DISPUTE_STORE == []


def _links(headers=ADMIN):
    dispute_id = DISPUTE_STORE[0]["dispute_id"]
    return client.get(f"/api/v1/admin/disputes/{dispute_id}/documents", headers=headers)


def test_an_admin_gets_links_that_last_ten_minutes(bucket):
    store = bucket()
    _submit()
    data = _links().json()["data"]
    assert [d["kind"] for d in data["documents"]] == ["front", "back"]
    assert all(d["url"].startswith("https://kho.test/storage/v1/object/sign/kho-thu/disputes/") for d in data["documents"])
    asked = [json.loads(body)["expiresIn"] for _, path, body in store.calls if path.startswith("/object/sign/")]
    assert asked == [600, 600] and data["expires_in"] == 600


def test_opening_the_papers_is_written_in_the_log():
    _submit()
    assert _links().status_code == 200
    assert (AuditRepository.LOGS[0]["action"], AuditRepository.LOGS[0]["actor_id"]) == ("VIEW_DISPUTE_DOCUMENTS", "adm")
    assert "token" not in str(AuditRepository.LOGS[0])


def test_only_admins_get_links():
    _submit()
    user = create_access_token({"sub": "u", "phone": "0900000614", "role": "user"})
    assert _links(headers={}).status_code == 401
    assert _links(headers={"Authorization": f"Bearer {user}"}).status_code == 403


def test_a_local_link_stops_working_after_ten_minutes(monkeypatch):
    _submit()
    url = _links().json()["data"]["documents"][0]["url"]
    opened = client.get(url)
    assert (opened.status_code, opened.headers["content-type"], opened.headers["cache-control"]) == (200, "image/jpeg", "no-store")
    now = time.time()
    monkeypatch.setattr("backend.app.core.security.time.time", lambda: now + 601)
    assert client.get(url).status_code == 404


def test_a_sign_in_token_does_not_open_a_photo():
    _submit()
    assert client.get(f"/api/v1/disputes/documents/{ADMIN['Authorization'][7:]}").status_code == 404


def test_storage_that_cannot_sign_gives_a_clear_error(bucket):
    _submit()
    bucket(fail_at=1)
    assert _detail(_links()) == (503, "DOCUMENT_UNAVAILABLE")


def test_photos_are_deleted_thirty_days_after_the_decision():
    for _ in range(3):
        _submit()
    now = datetime.now(timezone.utc)
    old, recent, waiting = DISPUTE_STORE
    old.update(status="REJECTED", resolved_at=(now - timedelta(days=31)).isoformat())
    recent.update(status="REJECTED", resolved_at=(now - timedelta(days=29)).isoformat())
    assert dispute_service.purge_old_documents(now) == 1
    assert [len(dispute_service.admin_view(d)["documents"]) for d in (old, recent, waiting)] == [0, 2, 2]
    assert len(PrivateDocumentStore.LOCAL) == 4


def test_photos_that_could_not_be_deleted_are_tried_again(bucket, monkeypatch):
    store = bucket()
    _submit()
    DISPUTE_STORE[0].update(status="ACCEPTED", resolved_at="2026-01-01T00:00:00+00:00")
    working = PrivateDocumentStore.delete
    monkeypatch.setattr(PrivateDocumentStore, "delete", lambda paths: (_ for _ in ()).throw(TimeoutError()))
    assert dispute_service.purge_old_documents() == 0
    monkeypatch.setattr(PrivateDocumentStore, "delete", working)
    assert dispute_service.purge_old_documents() == 1
    assert store.objects == {}
