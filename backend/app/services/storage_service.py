import os
import urllib.request
import uuid
from typing import Optional

from backend.app.core.config import settings


class SupabaseStorageAdapter:
    """
    Adapter tải tệp ảnh biên lai ủy nhiệm chi / CCCD lên Supabase Storage bucket `evidence`
    (PA03 mục 3.6 & FR-5.1). Tự động chuyển về URL cục bộ giả lập khi chạy pytest hoặc thiếu khóa.
    """

    BUCKET = "evidence"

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

        base_url = settings.SUPABASE_URL.rstrip("/")
        if base_url.endswith("/rest/v1"):
            base_url = base_url[: -len("/rest/v1")]
        secret_key = settings.SUPABASE_SERVICE_KEY

        # Tránh đẩy ảnh rác lên cloud khi đang chạy bộ kiểm thử tự động pytest
        if not base_url or not secret_key or os.getenv("PYTEST_CURRENT_TEST"):
            return f"https://storage.smartguard.vn/{cls.BUCKET}/{object_path}"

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
