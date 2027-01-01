import random
import sys
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.services.image_ocr_service import ImageOcrService
from backend.app.services.nlp_service import NLPService

FONT_CANDIDATES = (
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/tahoma.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
)


def _available_fonts() -> List[str]:
    found = [p for p in FONT_CANDIDATES if Path(p).is_file()]
    return found


def _load_font(font_path: Optional[str], size: int) -> Any:
    if font_path:
        try:
            return ImageFont.truetype(font_path, size)
        except Exception:
            pass
    return ImageFont.load_default()


def _render_screenshot(
    lines: List[str],
    size: Tuple[int, int],
    bg: Tuple[int, int, int],
    fg: Tuple[int, int, int],
    font_path: Optional[str],
    font_size: int,
    noise_level: int = 0,
    seed: int = 0,
) -> bytes:
    img = Image.new("RGB", size, bg)
    draw = ImageDraw.Draw(img)
    font = _load_font(font_path, font_size)
    y = max(20, int(size[1] * 0.14))
    line_step = max(font_size + 12, int(font_size * 1.45))
    for line in lines:
        draw.text((28, y), line, fill=fg, font=font)
        y += line_step
    if noise_level > 0:
        rng = random.Random(seed)
        px = img.load()
        for _ in range(noise_level):
            x = rng.randrange(size[0])
            yy = rng.randrange(size[1])
            r, g, b = px[x, yy]
            delta = rng.randint(-18, 18)
            px[x, yy] = (max(0, min(255, r + delta)), max(0, min(255, g + delta)), max(0, min(255, b + delta)))
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def build_20_cases() -> List[Dict[str, object]]:
    fonts = _available_fonts()
    def f(i: int) -> Optional[str]:
        return fonts[i % len(fonts)] if fonts else None

    return [
        {"id": "case_01", "lines": ["Chuyen coc phong tro", "STK: 190000000101", "SDT: 0900000101"], "phones": ["0900000101"], "accounts": ["190000000101"], "size": (720, 320), "bg": (255, 255, 255), "fg": (20, 20, 20), "font": f(0), "fs": 30, "noise": 0},
        {"id": "case_02", "lines": ["Ngan hang Vietcombank", "So tai khoan: 1900 0000 0102", "Lien he: 0900 000 102"], "phones": ["0900000102"], "accounts": ["190000000102"], "size": (760, 320), "bg": (245, 247, 250), "fg": (15, 23, 42), "font": f(1), "fs": 28, "noise": 0},
        {"id": "case_03", "lines": ["MBBank chuyen tien gap", "STK 1900-0000-0103", "Goi ngay 0900.000.103"], "phones": ["0900000103"], "accounts": ["190000000103"], "size": (740, 320), "bg": (235, 245, 255), "fg": (10, 30, 60), "font": f(2), "fs": 28, "noise": 0},
        {"id": "case_04", "lines": ["Thong bao VietQR", "Tai khoan: 190000000104", "So tien: 500.000 VND"], "phones": [], "accounts": ["190000000104"], "size": (640, 280), "bg": (255, 253, 245), "fg": (30, 30, 30), "font": f(3), "fs": 30, "noise": 0},
        {"id": "case_05", "lines": ["Can bo cong an xac minh", "Goi so 0900000105 gap", "Chuyen vao STK 190000000105"], "phones": ["0900000105"], "accounts": ["190000000105"], "size": (760, 320), "bg": (255, 255, 255), "fg": (0, 0, 0), "font": f(4), "fs": 28, "noise": 0},
        {"id": "case_06", "lines": ["Tuyen CTV viec nhe luong cao", "Zalo: 0900000106", "Nap tien STK: 190000000106"], "phones": ["0900000106"], "accounts": ["190000000106"], "size": (780, 340), "bg": (240, 242, 245), "fg": (25, 25, 25), "font": f(0), "fs": 28, "noise": 200},
        {"id": "case_07", "lines": ["Thanh toan don hang", "STK: 1900 0000 0107", "BIDV"], "phones": [], "accounts": ["190000000107"], "size": (440, 220), "bg": (255, 255, 255), "fg": (20, 20, 20), "font": f(1), "fs": 22, "noise": 0},
        {"id": "case_08", "lines": ["Goi lai so nay", "0900000108", "Khan cap"], "phones": ["0900000108"], "accounts": [], "size": (380, 200), "bg": (250, 250, 250), "fg": (15, 15, 15), "font": f(2), "fs": 26, "noise": 0},
        {"id": "case_09", "lines": ["Chuyen khoan dat coc", "So TK: 190000000109", "SDT: 0900000109"], "phones": ["0900000109"], "accounts": ["190000000109"], "size": (680, 300), "bg": (18, 24, 38), "fg": (240, 244, 248), "font": f(3), "fs": 30, "noise": 0},
        {"id": "case_10", "lines": ["VietinBank", "STK 190000000110", "SDT 0900000110"], "phones": ["0900000110"], "accounts": ["190000000110"], "size": (600, 260), "bg": (255, 255, 255), "fg": (50, 50, 50), "font": f(4), "fs": 26, "noise": 300},
        {"id": "case_11", "lines": ["Ma VietQR thanh toan", "Thu huong: 190000000111", "Techcombank"], "phones": [], "accounts": ["190000000111"], "size": (680, 280), "bg": (255, 248, 248), "fg": (40, 20, 20), "font": f(0), "fs": 28, "noise": 0},
        {"id": "case_12", "lines": ["Ho tro hoan tien", "Lien he SDT: 0900 000 112", "STK: 1900 0000 0112"], "phones": ["0900000112"], "accounts": ["190000000112"], "size": (760, 320), "bg": (236, 253, 245), "fg": (20, 40, 30), "font": f(1), "fs": 28, "noise": 0},
        {"id": "case_13", "lines": ["Phi xac minh ho so", "Chuyen vao: 190000000113", "Hotline: 0900000113"], "phones": ["0900000113"], "accounts": ["190000000113"], "size": (720, 300), "bg": (255, 255, 255), "fg": (10, 10, 10), "font": f(2), "fs": 30, "noise": 0},
        {"id": "case_14", "lines": ["Chu tro xac nhan coc", "ACB 190000000114", "Goi 0900000114"], "phones": ["0900000114"], "accounts": ["190000000114"], "size": (640, 280), "bg": (244, 244, 245), "fg": (24, 24, 27), "font": f(3), "fs": 28, "noise": 150},
        {"id": "case_15", "lines": ["Giao dich nhanh Napas", "STK: 1900-0000-0115", "SDT: 0900-000-115"], "phones": ["0900000115"], "accounts": ["190000000115"], "size": (740, 320), "bg": (255, 255, 255), "fg": (0, 0, 0), "font": f(4), "fs": 30, "noise": 0},
        {"id": "case_16", "lines": ["Thong tin chuyen khoan", "So TK: 190000000116", "Khong gui OTP"], "phones": [], "accounts": ["190000000116"], "size": (700, 300), "bg": (239, 246, 255), "fg": (30, 58, 138), "font": f(0), "fs": 28, "noise": 0},
        {"id": "case_17", "lines": ["Nho chuyen tien vien phi", "SDT: 0900.000.117", "Agribank: 190000000117"], "phones": ["0900000117"], "accounts": ["190000000117"], "size": (760, 320), "bg": (255, 255, 255), "fg": (35, 35, 35), "font": f(1), "fs": 28, "noise": 0},
        {"id": "case_18", "lines": ["Tam giu tien bao dam", "STK 190000000118", "SDT 0900000118"], "phones": ["0900000118"], "accounts": ["190000000118"], "size": (920, 380), "bg": (248, 250, 252), "fg": (15, 23, 42), "font": f(2), "fs": 34, "noise": 0},
        {"id": "case_19", "lines": ["Don vi van chuyen", "Lien he: 0900000119", "Chuyen phi: 190000000119"], "phones": ["0900000119"], "accounts": ["190000000119"], "size": (760, 320), "bg": (254, 249, 195), "fg": (30, 30, 20), "font": f(3), "fs": 28, "noise": 0},
        {"id": "case_20", "lines": ["VPBank xac nhan", "STK: 1900 0000 0120", "SDT: 0900 000 120"], "phones": ["0900000120"], "accounts": ["190000000120"], "size": (680, 300), "bg": (255, 255, 255), "fg": (20, 20, 20), "font": f(4), "fs": 28, "noise": 250},
    ]


def evaluate_20_images() -> Dict[str, object]:
    cases = build_20_cases()
    passed = 0
    details: List[Dict[str, object]] = []
    for idx, case in enumerate(cases, 1):
        img_bytes = _render_screenshot(
            lines=case["lines"],  # type: ignore[arg-type]
            size=case["size"],  # type: ignore[arg-type]
            bg=case["bg"],  # type: ignore[arg-type]
            fg=case["fg"],  # type: ignore[arg-type]
            font_path=case["font"],  # type: ignore[arg-type]
            font_size=int(case["fs"]),  # type: ignore[arg-type]
            noise_level=int(case["noise"]),  # type: ignore[arg-type]
            seed=idx,
        )
        text = ImageOcrService.extract_text_from_image(img_bytes, allow_llm_fallback=False)
        extracted = NLPService.extract_vietnamese_entities(text)
        expected_phones = set(case["phones"])  # type: ignore[arg-type]
        expected_accounts = set(case["accounts"])  # type: ignore[arg-type]
        got_phones = set(extracted["phone_numbers"])
        got_accounts = set(extracted["bank_accounts"])
        ok = expected_phones.issubset(got_phones) and expected_accounts.issubset(got_accounts)
        if ok:
            passed += 1
        details.append(
            {
                "id": case["id"],
                "ok": ok,
                "expected_counts": (len(expected_phones), len(expected_accounts)),
                "matched_counts": (len(expected_phones & got_phones), len(expected_accounts & got_accounts)),
                "raw_len": len(text),
            }
        )
    accuracy = round((passed / len(cases)) * 100.0, 1)
    return {"passed": passed, "total": len(cases), "accuracy_percent": accuracy, "details": details}


def main() -> int:
    report = evaluate_20_images()
    for row in report["details"]:  # type: ignore[attr-defined]
        mark = "PASS" if row["ok"] else "FAIL"
        print(
            f"  [{mark}] {row['id']} phones/accounts matched={row['matched_counts']}/{row['expected_counts']} ocr_chars={row['raw_len']}"
        )
    print(f"Summary: {report['passed']}/{report['total']} ({report['accuracy_percent']}%)")
    if float(report["accuracy_percent"]) < 90.0:  # type: ignore[arg-type]
        print("ERROR: OCR entity extraction accuracy below 90% threshold.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
