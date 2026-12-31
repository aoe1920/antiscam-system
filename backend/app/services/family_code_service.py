import base64
import hashlib
import hmac
import re
import secrets
import time
from typing import List, Optional, Tuple

import cv2
import numpy as np

from backend.app.core.config import settings

CODE_TTL_SEC = 600
_CODE = re.compile(r"SGF1\.([A-Za-z0-9_-]{16})\.(\d{10})\.([A-Za-z0-9_-]{22})")
_QR_ATTEMPTS = 5


class InvalidCode(ValueError):
    pass


class ExpiredCode(ValueError):
    pass


def _sign(body: str) -> str:
    key = settings.EFFECTIVE_SECRET_KEY.encode("utf-8")
    digest = hmac.new(key, f"family-invite:{body}".encode("utf-8"), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest[:16]).decode("ascii").rstrip("=")


def code_hash(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


def new_code(now: Optional[float] = None) -> Tuple[str, int]:
    """A random ticket: the server keeps whose it is, so the code itself says nothing about the owner."""
    expires_at = int(time.time() if now is None else now) + CODE_TTL_SEC
    body = f"SGF1.{secrets.token_urlsafe(12)}.{expires_at}"
    return f"{body}.{_sign(body)}", expires_at


def check_code(raw: str, now: Optional[float] = None) -> str:
    code = (raw or "").strip()
    match = _CODE.fullmatch(code)
    if not match or not hmac.compare_digest(_sign(code.rsplit(".", 1)[0]), match.group(3)):
        raise InvalidCode()
    if int(match.group(2)) <= (time.time() if now is None else now):
        raise ExpiredCode()
    return code


def qr_rows(code: str) -> Optional[List[str]]:
    """Rows of 0 and 1, where 1 is a dark square. None when the drawing cannot be read back."""
    params = cv2.QRCodeEncoder_Params()
    params.correction_level = cv2.QRCodeEncoder_CORRECT_LEVEL_M
    drawn = cv2.QRCodeEncoder_create(params).encode(code)
    dark = np.argwhere(drawn == 0)
    if dark.size == 0:
        return None
    top, left = dark.min(axis=0)
    bottom, right = dark.max(axis=0)
    cells = drawn[top : bottom + 1, left : right + 1]
    picture = cv2.copyMakeBorder(cells, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=255)
    picture = cv2.resize(picture, None, fx=8, fy=8, interpolation=cv2.INTER_NEAREST)
    if cv2.QRCodeDetector().detectAndDecode(picture)[0] != code:
        return None
    return ["".join("1" if cell == 0 else "0" for cell in row) for row in cells]


def new_code_with_qr() -> Tuple[str, int, List[str]]:
    for _ in range(_QR_ATTEMPTS):
        code, expires_at = new_code()
        rows = qr_rows(code)
        if rows:
            return code, expires_at, rows
    raise RuntimeError("could not draw a readable QR code")
