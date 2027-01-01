import base64
import json
import os
import re
import threading
import urllib.request
from io import BytesIO
from typing import Any, List, Optional, Tuple

try:
    from PIL import Image, ImageFilter, ImageOps
except ImportError:
    Image = None
    ImageFilter = None
    ImageOps = None

try:
    import numpy as np
except ImportError:
    np = None

try:
    import cv2
except ImportError:
    cv2 = None

_LABEL_PREFIX_RE = re.compile(
    r"(?i)(?<![a-z0-9/])(stk|số\s*tk|so\s*tk|sđt|sdt|tk|hotline|tel|zalo|nhận\s*tiền|chuyển\s*khoản|tài\s*khoản|vcb|tcb|bidv|mb|mbbank|acb|tpb|vpb|ctg|agribank)(?=\d)"
)
_DIGIT_BEFORE_LABEL_RE = re.compile(
    r"(?i)(?<=\d)(?=(?:stk|sđt|sdt|hotline|tel|zalo|tài\s*khoản|số\s*tk|so\s*tk|chuyển|liên\s*hệ|hoặc|hoac|ngân\s*hàng|ngan\s*hang|để|gặp|vcb|tcb|bidv|mbbank|acb|tpbank|vpbank|agribank)\b)"
)
_GROUPED_DIGIT_GLUE_RE = re.compile(r"(?i)(?<=[a-zà-ỹ])(?=0(?:3|5|7|8|9|2)\d{8,9}\b)")
_SPACED_WORD_DIGIT_RE = re.compile(r"(?i)\b(số|so|gọi|goi|mã|ma|cọc|coc|tại|tai|vào|vao|tới|toi|sđt|sdt|stk|tk)(\d{6,19})")
_NO_SPACE_KEYWORD_RE = re.compile(r"(?i)(?<=[^\W\d_])(?=(?:stk|sdt|sđt)\b)")


def _restore_label_spacing(line: str) -> str:
    """RapidOCR sometimes drops spaces around tight labels stuck to digits."""
    if not line or "://" in line or "www." in line.lower():
        return line.strip()
    if re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?", line.strip(), re.IGNORECASE):
        return line.strip()
    text = line.strip()
    text = _LABEL_PREFIX_RE.sub(r"\1 ", text)
    text = _SPACED_WORD_DIGIT_RE.sub(r"\1 \2", text)
    text = _DIGIT_BEFORE_LABEL_RE.sub(" ", text)
    text = _NO_SPACE_KEYWORD_RE.sub(" ", text)
    text = _GROUPED_DIGIT_GLUE_RE.sub(" ", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()


def _format_ocr_lines(raw_result: Any) -> str:
    if not raw_result:
        return ""
    items: List[Tuple[float, float, str]] = []
    for entry in raw_result:
        if not entry or len(entry) < 2:
            continue
        box, text = entry[0], entry[1]
        clean = str(text or "").strip()
        if not clean:
            continue
        if isinstance(entry, (list, tuple)) and len(entry) >= 3:
            try:
                conf = float(entry[2])
                if conf < 0.35:
                    continue
            except (TypeError, ValueError):
                pass
        y_center = 0.0
        x_left = 0.0
        try:
            if box and len(box) >= 4:
                y_center = sum(float(pt[1]) for pt in box) / len(box)
                x_left = min(float(pt[0]) for pt in box)
        except Exception:
            y_center = 0.0
            x_left = 0.0
        items.append((y_center, x_left, _restore_label_spacing(clean)))
    if not items:
        return ""
    items.sort(key=lambda item: (round(item[0] / 12.0), item[1]))
    lines = [item[2] for item in items if item[2]]
    return "\n".join(lines).strip()


def _text_quality_score(text: str) -> Tuple[int, int]:
    alnum = sum(1 for ch in text if ch.isalnum())
    digits = sum(1 for ch in text if ch.isdigit())
    return (1 if digits >= 8 else 0, alnum + digits)


class ImageOcrService:
    _engine: Optional[Any] = None
    _init_attempted: bool = False
    _lock = threading.Lock()
    _run_lock = threading.Lock()

    @classmethod
    def _get_engine(cls) -> Optional[Any]:
        if cls._engine is not None:
            return cls._engine
        with cls._lock:
            if cls._init_attempted:
                return cls._engine
            cls._init_attempted = True
            try:
                from rapidocr_onnxruntime import RapidOCR
                cls._engine = RapidOCR()
            except Exception:
                cls._engine = None
            return cls._engine

    @classmethod
    def _prepare_rgb(cls, image_bytes: bytes) -> Optional[Any]:
        if Image is None or not image_bytes:
            return None
        with Image.open(BytesIO(image_bytes)) as img:
            if img.mode in ("RGBA", "LA", "P"):
                rgba = img.convert("RGBA")
                bg = Image.new("RGB", rgba.size, (255, 255, 255))
                bg.paste(rgba, mask=rgba.split()[-1])
                rgb = bg
            else:
                rgb = img.convert("RGB")
            w, h = rgb.size
            if min(w, h) < 500 and max(w, h) * 2 <= 2400:
                rgb = rgb.resize((w * 2, h * 2), Image.Resampling.LANCZOS)
            return rgb

    @classmethod
    def _to_ocr_input(cls, pil_img: Any) -> Any:
        if np is not None and cv2 is not None:
            return cv2.cvtColor(np.asarray(pil_img, dtype=np.uint8), cv2.COLOR_RGB2BGR)
        buf = BytesIO()
        pil_img.save(buf, format="PNG")
        return buf.getvalue()

    @classmethod
    def _gemini_ocr_fallback(cls, image_bytes: bytes, mime_type: str = "image/png") -> str:
        from backend.app.core.config import settings
        from backend.app.services.nlp_service import NLPService

        keys = NLPService._next_gemini_keys()
        if not keys or not image_bytes:
            return ""
        model_name = settings.GEMINI_MODEL or "gemini-3.1-flash-lite-preview"
        encoded = base64.b64encode(image_bytes).decode("ascii")
        prompt = (
            "Đọc nguyên văn toàn bộ chữ tiếng Việt, số điện thoại, số tài khoản ngân hàng và đường dẫn "
            "trong ảnh này. Chỉ trả về đúng văn bản đọc được, không thêm bình luận."
        )
        body = json.dumps(
            {
                "contents": [
                    {
                        "parts": [
                            {"text": prompt},
                            {"inline_data": {"mime_type": mime_type, "data": encoded}},
                        ]
                    }
                ]
            }
        ).encode("utf-8")
        for key in keys:
            try:
                endpoint = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent?key={key}"
                )
                req = urllib.request.Request(endpoint, data=body, headers={"Content-Type": "application/json"})
                with urllib.request.urlopen(req, timeout=8.0) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                return str(raw["candidates"][0]["content"]["parts"][0]["text"] or "").strip()
            except Exception:
                continue
        return ""

    @classmethod
    def extract_text_from_image(
        cls,
        image_bytes: bytes,
        allow_llm_fallback: bool = True,
        mime_type: str = "image/png",
    ) -> str:
        if not image_bytes:
            return ""

        engine = cls._get_engine()
        if engine is not None:
            try:
                rgb = cls._prepare_rgb(image_bytes)
                if rgb is not None:
                    with cls._run_lock:
                        raw_first, _ = engine(cls._to_ocr_input(rgb))
                    best_text = _format_ocr_lines(raw_first)
                    non_space = sum(1 for ch in best_text if not ch.isspace())
                    digit_count = sum(1 for ch in best_text if ch.isdigit())
                    if non_space < 10 or digit_count == 0:
                        gray = ImageOps.autocontrast(rgb.convert("L"), cutoff=1)
                        enhanced = gray.filter(ImageFilter.SHARPEN).convert("RGB")
                        with cls._run_lock:
                            raw_second, _ = engine(cls._to_ocr_input(enhanced))
                        second_text = _format_ocr_lines(raw_second)
                        if _text_quality_score(second_text) > _text_quality_score(best_text):
                            best_text = second_text
                        # Invert dark backgrounds if still nearly empty.
                        if sum(1 for ch in best_text if not ch.isspace()) < 6:
                            inverted = ImageOps.invert(gray).convert("RGB")
                            with cls._run_lock:
                                raw_inv, _ = engine(cls._to_ocr_input(inverted))
                            inv_text = _format_ocr_lines(raw_inv)
                            if _text_quality_score(inv_text) > _text_quality_score(best_text):
                                best_text = inv_text
                    if best_text:
                        return best_text
            except Exception:
                pass

        if allow_llm_fallback and not os.getenv("PYTEST_CURRENT_TEST"):
            return cls._gemini_ocr_fallback(image_bytes, mime_type=mime_type)
        return ""
