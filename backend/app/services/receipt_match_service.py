import re
import urllib.request
from collections import OrderedDict
from datetime import datetime, timezone
from io import BytesIO
from typing import Any, Dict, Optional

from PIL import Image

from backend.app.core.pg_admin import AdminPgStore
from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.storage_service import SupabaseStorageAdapter
from backend.app.services.vision_service import VisionService

READINGS: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
MAX_READINGS = 500
FEWEST_VISIBLE = 4

_MASK = re.compile(r"[*•●∙·#…]+|\.{2,}")


class ReceiptMissing(Exception):
    pass


def _account(raw: Optional[str]) -> str:
    """Digits and letters only, with each hidden stretch written as one or more stars."""
    text = _MASK.sub(lambda m: "*" * len(m.group(0)), str(raw or ""))
    text = re.sub(r"[\s.\-]", "", text).upper()
    if re.fullmatch(r"[0-9X*]+", text):
        text = text.replace("X", "*")
    return text if re.fullmatch(r"[0-9A-Z*]{4,40}", text) else ""


def _same(reported: str, seen: str) -> Optional[bool]:
    """Compares only what the receipt shows; None when too little of it is visible."""
    if "*" not in seen:
        return seen == reported
    if len(seen.replace("*", "")) < FEWEST_VISIBLE:
        return None
    if len(seen) == len(reported):
        return all(s in ("*", r) for s, r in zip(seen, reported))
    first, *middle, last = re.split(r"\*+", seen)
    if len(first) + len(last) > len(reported) or not (reported.startswith(first) and reported.endswith(last)):
        return False
    rest = reported[len(first) : len(reported) - len(last)]
    for part in middle:
        at = rest.find(part)
        if at < 0:
            return False
        rest = rest[at + len(part) :]
    return True


def _written_in(text: str, account: str) -> bool:
    if len(account) < 6:
        return False
    spaced = r"[ .\-]?".join(map(re.escape, account))
    return re.search(rf"(?<![0-9A-Z]){spaced}(?![0-9A-Z])", text.upper()) is not None


def compare(report: Dict[str, Any], reading: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    is_account = report.get("entity_type") == "bank_account"
    reported = _account(report.get("entity_value")) if is_account else ""
    shown = (reading or {}).get("account") or ""
    answer = {
        "checked": reading is not None,
        "result": None,
        "reported_account": report.get("entity_value") if is_account else None,
        "receipt_account": shown or None,
        "partial": "*" in shown,
        "checked_at": (reading or {}).get("checked_at"),
    }
    if reading is None:
        return answer
    if not is_account:
        return {**answer, "result": "not_applicable"}
    if reading.get("also_written") == reported:
        return {**answer, "result": "match", "receipt_account": reported, "partial": False}
    same = _same(reported, shown) if shown else None
    return {**answer, "result": {True: "match", False: "mismatch", None: "unreadable"}[same]}


def _photo_of(report: Dict[str, Any]) -> bytes:
    url = str(report.get("evidence_url") or "")
    if url in SupabaseStorageAdapter.LOCAL:
        return SupabaseStorageAdapter.LOCAL[url]
    own = SupabaseStorageAdapter.public_prefix()
    if not own or not url.startswith(own):
        raise ReceiptMissing()
    try:
        with urllib.request.urlopen(url, timeout=8.0) as response:
            photo = response.read(VisionService.MAX_IMAGE_BYTES + 1)
    except Exception as exc:
        raise ReceiptMissing() from exc
    if not photo or len(photo) > VisionService.MAX_IMAGE_BYTES:
        raise ReceiptMissing()
    return photo


def _read(photo: bytes, reported: str) -> Optional[Dict[str, Any]]:
    """None when nothing could look at the photo, so the answer must not be kept."""
    try:
        with Image.open(BytesIO(photo)) as image:
            mime = Image.MIME.get(image.format or "", "image/png")
    except Exception as exc:
        raise ReceiptMissing() from exc
    vision = VisionService._analyze_receipt_with_gemini(photo, mime_type=mime)
    code = VisionService.decode_qr_image(photo)
    qr = VisionService.parse_vietqr_tlv(code) if code else None
    account = _account(vision["extracted_account"]) or _account(qr.account_number if qr and qr.is_valid else None)
    if not vision["available"] and not account:
        return None
    return {
        "account": account,
        "also_written": reported if reported and _written_in(vision["ocr_text"], reported) else "",
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }


def saved_reading(report_id: str) -> Optional[Dict[str, Any]]:
    if SupabasePgStore.is_enabled():
        return AdminPgStore.receipt_reading(report_id)
    return READINGS.get(report_id)


def check(report: Dict[str, Any], again: bool = False) -> Dict[str, Any]:
    """For the admin to look at; it never changes the report."""
    report_id = report["report_id"]
    reading = saved_reading(report_id)
    if reading is None or again:
        reported = _account(report["entity_value"]) if report.get("entity_type") == "bank_account" else ""
        fresh = _read(_photo_of(report), reported)
        if fresh is None:
            return {**compare(report, reading or {}), "saved": False}
        reading = fresh
        if SupabasePgStore.is_enabled():
            AdminPgStore.save_receipt_reading(report_id, reading)
        else:
            READINGS[report_id] = reading
            while len(READINGS) > MAX_READINGS:
                READINGS.popitem(last=False)
    return {**compare(report, reading), "saved": True}
