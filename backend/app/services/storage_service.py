import json
import os
import threading
import time
import urllib.parse
import urllib.request
import uuid
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from typing import Any, List, Optional, Tuple

from PIL import Image, ImageOps

from backend.app.core.config import settings
from backend.app.core.security import create_access_token, decode_access_token


class UnusablePhoto(ValueError):
    pass


class DocumentStoreError(Exception):
    pass


def _supabase_base_url() -> str:
    base_url = settings.SUPABASE_URL.rstrip("/")
    return base_url[: -len("/rest/v1")] if base_url.endswith("/rest/v1") else base_url


# One photo at a time, always in the same thread: an unpacked photo takes about 100 MB, a thread keeps
# that memory once it had it, and the server has 512 MB for everything.
_PHOTOS = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sg-photo")


def clean_photo(raw: bytes) -> bytes:
    """Checks the content of the file, and redraws it as a JPEG so nothing but the picture is kept."""
    return _PHOTOS.submit(_redraw, raw).result()


def _redraw(raw: bytes) -> bytes:
    largest = (PrivateDocumentStore.MAX_SIDE, PrivateDocumentStore.MAX_SIDE)
    try:
        with Image.open(BytesIO(raw), formats=("JPEG", "PNG", "WEBP")) as opened:
            if opened.width * opened.height > PrivateDocumentStore.MAX_PIXELS:
                raise UnusablePhoto("too many pixels")
            opened.draft(None, largest)
            opened.thumbnail(largest)
            upright = ImageOps.exif_transpose(opened)
            if upright.mode not in ("RGB", "L"):
                upright = upright.convert("RGBA")
                paper = Image.new("RGB", upright.size, "white")
                paper.paste(upright, mask=upright.getchannel("A"))
                upright = paper
    except UnusablePhoto:
        raise
    except Exception as exc:
        raise UnusablePhoto("not a readable JPEG, PNG or WebP") from exc
    plain = Image.new(upright.mode, upright.size)
    plain.paste(upright)
    out = BytesIO()
    plain.save(out, format="JPEG", quality=90)
    return out.getvalue()


class PrivateDocumentStore:
    """Identity papers: kept in a private bucket and opened only through short-lived links."""

    PREFIX = "disputes/"
    LINK_TTL_SEC = 600
    MAX_PIXELS = 25_000_000
    MAX_SIDE = 2400
    TIMEOUT_SEC = 12.0
    LOCAL_MAX = 60

    LOCAL: "OrderedDict[str, bytes]" = OrderedDict()
    _lock = threading.Lock()
    _private_until = 0.0

    @classmethod
    def credentials(cls) -> Optional[Tuple[str, str]]:
        if os.getenv("PYTEST_CURRENT_TEST"):
            return None
        base_url, key = _supabase_base_url(), settings.SUPABASE_SERVICE_KEY
        return (base_url, key) if base_url and key else None

    @classmethod
    def _call(cls, method: str, path: str, body: Optional[bytes] = None, content_type: str = "application/json") -> Any:
        base_url, key = cls.credentials() or ("", "")
        request = urllib.request.Request(
            f"{base_url}/storage/v1{path}",
            data=body,
            headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": content_type},
            method=method,
        )
        try:
            with urllib.request.urlopen(request, timeout=cls.TIMEOUT_SEC) as response:
                return json.loads(response.read() or b"{}")
        except Exception as exc:
            raise DocumentStoreError(f"{method} failed: {type(exc).__name__}") from exc

    @classmethod
    def _bucket(cls) -> str:
        return urllib.parse.quote(settings.SUPABASE_KYC_BUCKET, safe="")

    @classmethod
    def _require_private_bucket(cls) -> None:
        if time.monotonic() < cls._private_until:
            return
        if cls._call("GET", f"/bucket/{cls._bucket()}").get("public") is not False:
            raise DocumentStoreError("bucket is not private")
        cls._private_until = time.monotonic() + cls.LINK_TTL_SEC

    @classmethod
    def owns(cls, path: Optional[str]) -> bool:
        return bool(path) and path.startswith(cls.PREFIX)

    @classmethod
    def save(cls, photo: bytes) -> str:
        path = f"{cls.PREFIX}{uuid.uuid4().hex}.jpg"
        if cls.credentials():
            cls._require_private_bucket()
            cls._call("POST", f"/object/{cls._bucket()}/{path}", photo, "image/jpeg")
            return path
        if settings.APP_ENV.lower() == "production":
            raise DocumentStoreError("storage is not configured")
        with cls._lock:
            cls.LOCAL[path] = photo
            while len(cls.LOCAL) > cls.LOCAL_MAX:
                cls.LOCAL.popitem(last=False)
        return path

    @classmethod
    def link(cls, path: str) -> str:
        """An address that works for LINK_TTL_SEC. Without Supabase it is a path on this server."""
        if cls.credentials():
            signed = cls._call(
                "POST",
                f"/object/sign/{cls._bucket()}/{path}",
                json.dumps({"expiresIn": cls.LINK_TTL_SEC}).encode("utf-8"),
            ).get("signedURL")
            if not signed:
                raise DocumentStoreError("no signed link")
            return f"{_supabase_base_url()}/storage/v1{signed}"
        if path not in cls.LOCAL:
            raise DocumentStoreError("photo is gone")
        return f"{settings.API_V1_STR}/disputes/documents/{create_access_token({'doc': path}, cls.LINK_TTL_SEC)}"

    @classmethod
    def open_local(cls, token: str) -> Optional[bytes]:
        claims = decode_access_token(token) or {}
        return cls.LOCAL.get(str(claims.get("doc") or ""))

    @classmethod
    def delete(cls, paths: List[Optional[str]]) -> None:
        mine = [path for path in paths if cls.owns(path)]
        if not mine:
            return
        if cls.credentials():
            cls._call("DELETE", f"/object/{cls._bucket()}", json.dumps({"prefixes": mine}).encode("utf-8"))
            return
        with cls._lock:
            for path in mine:
                cls.LOCAL.pop(path, None)


class SupabaseStorageAdapter:

    BUCKET = "evidence"
    LOCAL_MAX = 20

    LOCAL: "OrderedDict[str, bytes]" = OrderedDict()

    @classmethod
    def public_prefix(cls) -> str:
        base_url = _supabase_base_url()
        return f"{base_url}/storage/v1/object/public/{cls.BUCKET}/" if base_url else ""

    @classmethod
    def upload_evidence_image(
        cls,
        file_bytes: bytes,
        filename: Optional[str] = None,
        content_type: str = "image/png",
    ) -> str:
        ext = "png"
        if filename and "." in filename:
            ext = filename.rsplit(".", 1)[-1].lower()[:5] or "png"
        object_path = f"reports/{uuid.uuid4().hex}.{ext}"

        base_url = _supabase_base_url()
        secret_key = settings.SUPABASE_SERVICE_KEY

        if not base_url or not secret_key or os.getenv("PYTEST_CURRENT_TEST"):
            url = f"https://storage.smartguard.vn/{cls.BUCKET}/{object_path}"
            if settings.APP_ENV.lower() != "production":
                cls.LOCAL[url] = file_bytes
                while len(cls.LOCAL) > cls.LOCAL_MAX:
                    cls.LOCAL.popitem(last=False)
            return url

        upload_url = f"{base_url}/storage/v1/object/{cls.BUCKET}/{object_path}"
        headers = {
            "apikey": secret_key,
            "Authorization": f"Bearer {secret_key}",
            "Content-Type": content_type or "application/octet-stream",
            "x-upsert": "true",
        }
        try:
            req = urllib.request.Request(upload_url, data=file_bytes, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=8.0):
                return f"{base_url}/storage/v1/object/public/{cls.BUCKET}/{object_path}"
        except Exception:
            return f"https://storage.smartguard.vn/{cls.BUCKET}/{object_path}"
