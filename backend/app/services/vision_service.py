from io import BytesIO
import base64
import json
import os
import re
import urllib.request
from typing import Any, Dict, Optional, List, Tuple
from backend.app.schemas.verification import VietQRData

try:
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = 20_000_000
except ImportError:
    Image = None

try:
    import imagehash
except ImportError:
    imagehash = None

class VisionService:
    KNOWN_BANKS = {
        "168999": "CUBHCM",
        "422589": "CIMB",
        "458761": "HSBC",
        "533948": "Citibank",
        "546034": "CAKE",
        "546035": "Ubank",
        "555666": "BIDC",
        "668888": "KBank",
        "796500": "DBSBank",
        "801011": "Nonghyup",
        "963326": "TNEX",
        "963388": "Timo",
        "963666": "BNP HCM",
        "963668": "BNP HN",
        "963669": "ICBC",
        "963686": "ESUN",
        "963688": "BOCHK",
        "970400": "SaigonBank",
        "970403": "Sacombank",
        "970405": "Agribank",
        "970406": "Vikki",
        "970407": "Techcombank",
        "970408": "GPBank",
        "970409": "BacABank",
        "970410": "StandardChartered",
        "970412": "PVcomBank",
        "970414": "MBV",
        "970415": "VietinBank",
        "970416": "ACB",
        "970418": "BIDV",
        "970419": "NCB",
        "970421": "VRB",
        "970422": "MBBank",
        "970423": "TPBank",
        "970424": "ShinhanBank",
        "970425": "ABBANK",
        "970426": "MSB",
        "970427": "VietABank",
        "970428": "NamABank",
        "970429": "SCB",
        "970430": "PGBank",
        "970431": "Eximbank",
        "970432": "VPBank",
        "970433": "VietBank",
        "970434": "IndovinaBank",
        "970436": "Vietcombank",
        "970437": "HDBank",
        "970438": "BaoVietBank",
        "970439": "PublicBank",
        "970440": "SeABank",
        "970441": "VIB",
        "970442": "HongLeong",
        "970443": "SHB",
        "970444": "CBBank",
        "970446": "COOPBANK",
        "970448": "OCB",
        "970449": "LPBank",
        "970452": "KienLongBank",
        "970454": "VietCapitalBank",
        "970455": "IBKHN",
        "970456": "IBKHCM",
        "970457": "Woori",
        "970458": "UnitedOverseas",
        "970462": "KookminHN",
        "970463": "KookminHCM",
        "970465": "BSP",
        "970466": "KEBHanaHCM",
        "970467": "KEBHANAHN",
        "971005": "ViettelMoney",
        "971011": "VNPTMoney",
        "971022": "BaoKim",
        "971025": "MoMo",
        "971032": "MVAS",
        "971101": "ZaloPay",
        "971133": "PVcomBank Pay",
        "977777": "MAFC",
        "999888": "VBSP",
    }

    @classmethod
    def resolve_bank_name(cls, bank_bin: Optional[str], default: str = "Ngân hàng liên kết Napas") -> str:
        if not bank_bin:
            return default
        cleaned = bank_bin.strip()
        from backend.app.core.pg_store import SupabasePgStore
        row = SupabasePgStore.find_bank_by_bin(cleaned)
        if row and row.get("short_name"):
            return str(row["short_name"])
        return cls.KNOWN_BANKS.get(cleaned, default)

    @classmethod
    def compute_crc16(cls, data: str) -> str:
        crc = 0xFFFF
        for byte_val in data.encode("utf-8"):
            crc ^= byte_val << 8
            for _ in range(8):
                if crc & 0x8000:
                    crc = ((crc << 1) ^ 0x1021) & 0xFFFF
                else:
                    crc = (crc << 1) & 0xFFFF
        return f"{crc:04X}"

    @classmethod
    def parse_vietqr_tlv(cls, payload: str) -> VietQRData:
        if not payload or not isinstance(payload, str):
            return VietQRData(is_valid=False)

        payload = payload.strip()
        if "://" in payload:
            from urllib.parse import urlsplit
            parts = urlsplit(payload)
            host = (parts.hostname or "").lower()
            if (
                parts.scheme.lower() in ("http", "https")
                and not parts.username
                and not parts.password
                and host in ("img.vietqr.io", "vietqr.io")
            ):
                url_match = re.fullmatch(
                    r"/image/(\d{6})-([A-Za-z0-9]+)(?:-[A-Za-z0-9_]+)?\.(?:png|jpg|jpeg|webp)",
                    parts.path,
                    re.IGNORECASE,
                )
                if url_match:
                    return VietQRData(
                        is_valid=True,
                        bank_bin=url_match.group(1),
                        account_number=url_match.group(2),
                        raw_payload=payload,
                    )
            return VietQRData(is_valid=False, raw_payload=payload)

        if not payload.startswith("000201"):
            return VietQRData(is_valid=False, raw_payload=payload)

        result = VietQRData(is_valid=True, raw_payload=payload)
        idx = 0
        n = len(payload)
        has_tag_38 = False
        crc_valid = False

        try:
            while idx < n:
                if idx + 4 > n:
                    return VietQRData(is_valid=False, raw_payload=payload)
                tag = payload[idx:idx+2]
                len_str = payload[idx+2:idx+4]
                if not (tag.isdigit() and len_str.isdigit()):
                    return VietQRData(is_valid=False, raw_payload=payload)
                length = int(len_str)
                idx += 4
                if idx + length > n:
                    return VietQRData(is_valid=False, raw_payload=payload)
                val = payload[idx:idx+length]
                idx += length

                if tag == "01":
                    if val not in ("11", "12"):
                        return VietQRData(is_valid=False, raw_payload=payload)
                elif tag == "38":
                    if has_tag_38:
                        return VietQRData(is_valid=False, raw_payload=payload)
                    has_tag_38 = True
                    if not cls._parse_merchant_account_info(val, result):
                        return VietQRData(is_valid=False, raw_payload=payload)
                elif tag == "53":
                    if val != "704":
                        return VietQRData(is_valid=False, raw_payload=payload)
                elif tag == "54":
                    if not re.fullmatch(r"\d+(?:\.\d{1,2})?", val):
                        return VietQRData(is_valid=False, raw_payload=payload)
                    result.amount = float(val)
                elif tag == "58":
                    if val.upper() != "VN":
                        return VietQRData(is_valid=False, raw_payload=payload)
                elif tag == "62":
                    if not cls._parse_additional_data(val, result):
                        return VietQRData(is_valid=False, raw_payload=payload)
                elif tag == "63":
                    if length != 4 or idx != n:
                        return VietQRData(is_valid=False, raw_payload=payload)
                    expected_crc = cls.compute_crc16(payload[:-4])
                    if val.upper() != expected_crc:
                        return VietQRData(is_valid=False, raw_payload=payload)
                    crc_valid = True

            if not (has_tag_38 and crc_valid and result.bank_bin and result.account_number):
                return VietQRData(is_valid=False, raw_payload=payload)

            return result
        except Exception:
            return VietQRData(is_valid=False, raw_payload=payload)

    @classmethod
    def _parse_merchant_account_info(cls, sub_payload: str, result: VietQRData) -> bool:
        idx = 0
        n = len(sub_payload)
        aid: Optional[str] = None
        while idx < n:
            if idx + 4 > n:
                return False
            tag = sub_payload[idx:idx+2]
            len_str = sub_payload[idx+2:idx+4]
            if not (tag.isdigit() and len_str.isdigit()):
                return False
            length = int(len_str)
            idx += 4
            if idx + length > n:
                return False
            val = sub_payload[idx:idx+length]
            idx += length

            if tag == "00":
                aid = val.strip().upper()
            elif tag == "02":
                if val.strip().upper() not in ("QRIBFTTA", "QRIBFTTC"):
                    return False
            elif tag == "01":
                s_idx = 0
                s_n = len(val)
                while s_idx < s_n:
                    if s_idx + 4 > s_n:
                        return False
                    s_tag = val[s_idx:s_idx+2]
                    s_len_str = val[s_idx+2:s_idx+4]
                    if not (s_tag.isdigit() and s_len_str.isdigit()):
                        return False
                    s_len = int(s_len_str)
                    s_idx += 4
                    if s_idx + s_len > s_n:
                        return False
                    s_val = val[s_idx:s_idx+s_len]
                    s_idx += s_len

                    if s_tag == "00":
                        result.bank_bin = s_val.strip()
                    elif s_tag == "01":
                        result.account_number = s_val.strip()
        if aid != "A000000727":
            return False
        if not result.bank_bin or not re.fullmatch(r"\d{6}", result.bank_bin):
            return False
        return bool(result.account_number)

    @classmethod
    def _parse_additional_data(cls, sub_payload: str, result: VietQRData) -> bool:
        idx = 0
        n = len(sub_payload)
        while idx < n:
            if idx + 4 > n:
                return False
            tag = sub_payload[idx:idx+2]
            len_str = sub_payload[idx+2:idx+4]
            if not (tag.isdigit() and len_str.isdigit()):
                return False
            length = int(len_str)
            idx += 4
            if idx + length > n:
                return False
            val = sub_payload[idx:idx+length]
            idx += length
            if tag == "08":
                result.purpose = val
        return True

    @classmethod
    def hamming_distance(cls, hash1: str, hash2: str) -> int:
        try:
            val1 = int(hash1.strip(), 16)
            val2 = int(hash2.strip(), 16)
            xor_val = val1 ^ val2
            return bin(xor_val).count("1")
        except (ValueError, TypeError):
            return 64

    @classmethod
    def evaluate_image_similarity(cls, target_hash: str, scam_image_hashes: List[str]) -> Tuple[float, int, Optional[str]]:
        if not target_hash or not scam_image_hashes:
            return 0.0, 64, None

        min_dist = 64
        matched_hash = None

        for known_hash in scam_image_hashes:
            dist = cls.hamming_distance(target_hash, known_hash)
            if dist < min_dist:
                min_dist = dist
                matched_hash = known_hash

        if min_dist <= 10:
            penalty = round(100.0 - (min_dist * 5.0), 1)
            return penalty, min_dist, matched_hash

        return 0.0, min_dist, None

    @classmethod
    def decode_qr_image(cls, image_bytes: bytes) -> Optional[str]:
        if not image_bytes:
            return None

        if Image is not None:
            try:
                from pyzbar.pyzbar import decode as zbar_decode
                with Image.open(BytesIO(image_bytes)) as pil_img:
                    results = zbar_decode(pil_img)
                    if results:
                        decoded = results[0].data.decode("utf-8", errors="replace").strip()
                        if decoded:
                            return decoded
            except Exception:
                pass

        try:
            import cv2
            import numpy as np
            buf = np.frombuffer(image_bytes, dtype=np.uint8)
            mat = cv2.imdecode(buf, cv2.IMREAD_GRAYSCALE)
            if mat is None:
                return None
            detector = cv2.QRCodeDetector()
            decoded, _, _ = detector.detectAndDecode(mat)
            if decoded and decoded.strip():
                return decoded.strip()
            enlarged = cv2.resize(mat, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_NEAREST)
            decoded_up, _, _ = detector.detectAndDecode(enlarged)
            if decoded_up and decoded_up.strip():
                return decoded_up.strip()
        except Exception:
            pass

        return None

    @classmethod
    def compute_phash(cls, image_bytes: bytes) -> str:
        if not image_bytes or Image is None:
            raise ValueError("Invalid image bytes or Pillow unavailable")
        if len(image_bytes) > cls.MAX_IMAGE_BYTES:
            raise ValueError("Image exceeds maximum allowed byte size")

        with Image.open(BytesIO(image_bytes)) as img:
            if (img.format or "").upper() not in ("PNG", "JPEG", "WEBP", "BMP", "GIF"):
                raise ValueError("Unsupported image format")
            if img.width * img.height > 20_000_000:
                raise ValueError("Image dimensions exceed decompression safety limit")
            if imagehash is not None:
                return str(imagehash.phash(img))
            gray = img.convert("L").resize((9, 8), Image.Resampling.LANCZOS)
            pixels = list(gray.getdata())
            bits = 0
            for row in range(8):
                for col in range(8):
                    left = pixels[row * 9 + col]
                    right = pixels[row * 9 + col + 1]
                    bits = (bits << 1) | (1 if left > right else 0)
            return f"{bits:016x}"

    MAX_IMAGE_BYTES = 5 * 1024 * 1024
    EDITING_AND_AI_SIGNATURES = (
        "photoshop", "adobe", "canva", "picsart", "gimp", "photopea", "figma",
        "capcut", "midjourney", "stable diffusion", "comfyui", "dall-e", "dalle",
        "firefly", "generative", "ai_generated", "c2pa", "lightroom", "snapseed",
        "fotor", "remini", "flux", "imagen", "sora", "runway", "heygen", "elevenlabs",
        "trainedalgorithmicmedia", "digitalsourcetype", "fakebill", "billfake", "taobill",
        "meitu", "ibispaint", "procreate", "illustrator", "inkscape", "coreldraw",
    )

    @classmethod
    def check_receipt_semantic_consistency(cls, text: str) -> List[str]:
        if not text or not text.strip():
            return []
        issues: List[str] = []
        lowered = text.lower()

        for m in re.finditer(r"\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b", lowered):
            hh, mm = int(m.group(1)), int(m.group(2))
            ss = int(m.group(3)) if m.group(3) else 0
            if hh > 23 or mm > 59 or ss > 59:
                issues.append(f"Thời gian trên biên lai vô lý ({m.group(0)})")
                break

        for m in re.finditer(r"\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b", lowered):
            day, month = int(m.group(1)), int(m.group(2))
            max_days = {1: 31, 2: 29, 3: 31, 4: 30, 5: 31, 6: 30, 7: 31, 8: 31, 9: 30, 10: 31, 11: 30, 12: 31}
            if month < 1 or month > 12 or day < 1 or day > max_days.get(month, 31):
                issues.append(f"Ngày giao dịch trên biên lai không tồn tại ({m.group(0)})")
                break

        if re.search(r"chuyển\s*(?:tiền|khoản)\s*thành\s*công|giao\s*dịch\s*thành\s*công", lowered) and re.search(
            r"tạm\s*giữ\s*chờ\s*phí|nộp\s*phí\s*giải\s*ngân|số\s*dư\s*không\s*đủ|giao\s*dịch\s*thất\s*bại|bị\s*đóng\s*băng",
            lowered,
        ):
            issues.append("Trạng thái biên lai tự mâu thuẫn (báo thành công nhưng kèm thông báo treo/đòi phí)")

        amt_matches = re.findall(r"\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:vnd|vnđ|đ|đồng)\b", lowered)
        if amt_matches:
            digits_only = int(re.sub(r"[.,]", "", amt_matches[0]))
            has_ty_word = bool(re.search(r"\b(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+tỷ\b", lowered))
            has_trieu_word = bool(re.search(r"\b(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|mươi)\s+triệu\b", lowered))
            has_only_nghin_word = (
                bool(re.search(r"\b(?:trăm|mươi)\s+(?:nghìn|ngàn)\s+đồng\b", lowered))
                and not has_trieu_word
                and not has_ty_word
            )
            if digits_only >= 1_000_000 and has_only_nghin_word:
                issues.append("Số tiền bằng số (hàng triệu/tỷ) không khớp dòng số tiền bằng chữ (hàng nghìn)")
            elif digits_only < 1_000_000 and (has_trieu_word or has_ty_word):
                issues.append("Số tiền bằng số (dưới 1 triệu) không khớp dòng số tiền bằng chữ (hàng triệu/tỷ)")
            elif digits_only < 1_000_000_000 and has_ty_word:
                issues.append("Số tiền bằng số không khớp đơn vị hàng tỷ trong phần chữ")

        from datetime import datetime as _dt
        for dm in re.finditer(r"\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b", lowered):
            day, month, year = int(dm.group(1)), int(dm.group(2)), int(dm.group(3))
            try:
                _dt(year, month, day)
            except ValueError:
                issues.append(f"Ngày giao dịch trên biên lai không tồn tại ({dm.group(0)})")

        fake_markers = (
            "bill fake",
            "fake bill",
            "taobill",
            "tạo bill",
            "mẫu biên lai",
            "demo receipt",
            "sample receipt",
            "000000000000",
        )
        for marker in fake_markers:
            if marker in lowered:
                issues.append(f"Phát hiện dấu hiệu biên lai mẫu hoặc công cụ tạo bill giả ({marker})")
                break

        def _parse_money(raw: str) -> Optional[int]:
            cleaned = re.sub(r"[^\d]", "", raw)
            if not cleaned:
                return None
            return int(cleaned)

        m_before = re.search(r"s[oố]\s*d[uư]\s*(?:tr[uư][oớ]c|đ[aầ]u)\s*[:\-]?\s*([\d.,]+)", lowered)
        m_amount = re.search(r"(?:s[oố]\s*ti[eề]n|bi[eế]n\s*đ[oộ]ng)\s*[:\-+]?\s*([\d.,]+)", lowered)
        m_after = re.search(r"s[oố]\s*d[uư]\s*(?:sau|cu[oố]i|hi[eệ]n\s*t[aạ]i)\s*[:\-]?\s*([\d.,]+)", lowered)
        if m_before and m_amount and m_after:
            v_before = _parse_money(m_before.group(1))
            v_amount = _parse_money(m_amount.group(1))
            v_after = _parse_money(m_after.group(1))
            if v_before is not None and v_amount is not None and v_after is not None:
                if abs((v_before - v_amount) - v_after) > 1 and abs((v_before + v_amount) - v_after) > 1:
                    issues.append("Số dư trước, số tiền giao dịch và số dư sau không khớp phép tính")

        return issues

    @classmethod
    def compute_spectral_metrics(cls, image_bytes: bytes) -> Dict[str, float]:
        if not image_bytes or Image is None:
            raise ValueError("Invalid image bytes")
        import numpy as np

        with Image.open(BytesIO(image_bytes)) as img:
            gray = img.convert("L").resize((256, 256))
            arr = np.asarray(gray, dtype=np.float32)

        if float(arr.std()) < 1.0:
            return {
                "mid_freq_ratio": 0.0,
                "high_freq_ratio": 0.0,
                "spectral_peak_ratio": 1.0,
                "spectral_anomaly": 0.0,
            }

        win_1d = np.hanning(256).astype(np.float32)
        window = np.outer(win_1d, win_1d)
        centered = (arr - float(arr.mean())) * window
        mag = np.log1p(np.abs(np.fft.fftshift(np.fft.fft2(centered))))

        yy, xx = np.ogrid[:256, :256]
        radius = np.sqrt((yy - 128) ** 2 + (xx - 128) ** 2)
        max_r = 128.0
        total_energy = float(mag.sum()) + 1e-6
        mid_mask = (radius >= 0.15 * max_r) & (radius < 0.45 * max_r)
        high_mask = (radius >= 0.45 * max_r) & (radius <= max_r)
        outer_vals = mag[radius >= 0.5 * max_r]

        mid_ratio = float(mag[mid_mask].sum()) / total_energy
        high_ratio = float(mag[high_mask].sum()) / total_energy
        outer_median = float(np.median(outer_vals)) + 1e-6
        peak_ratio = float(np.percentile(outer_vals, 99.9)) / outer_median

        anomaly = 1.0 if (high_ratio < 0.08 or high_ratio > 0.72 or peak_ratio > 2.45) else 0.0
        return {
            "mid_freq_ratio": round(mid_ratio, 4),
            "high_freq_ratio": round(high_ratio, 4),
            "spectral_peak_ratio": round(peak_ratio, 4),
            "spectral_anomaly": anomaly,
        }

    @classmethod
    def compute_noise_metrics(cls, image_bytes: bytes) -> Dict[str, float]:
        if not image_bytes or Image is None:
            raise ValueError("Invalid image bytes")
        import numpy as np

        with Image.open(BytesIO(image_bytes)) as img:
            gray = img.convert("L")
            arr = np.asarray(gray, dtype=np.float32)

        h, w = arr.shape
        if h < 32 or w < 32:
            return {
                "median_noise_std": 0.0,
                "p95_noise_std": 0.0,
                "max_noise_std": 0.0,
                "noise_inconsistency_ratio": 1.0,
                "noise_splice_anomaly": 0.0,
            }

        lap = (
            arr[:-2, 1:-1]
            + arr[2:, 1:-1]
            + arr[1:-1, :-2]
            + arr[1:-1, 2:]
            - 4.0 * arr[1:-1, 1:-1]
        )
        lh, lw = lap.shape
        block = 16
        bh = lh // block
        bw = lw // block
        cropped = lap[: bh * block, : bw * block]
        stds = cropped.reshape(bh, block, bw, block).std(axis=(1, 3)).ravel()
        nonzero = stds[stds > 0.25]
        if nonzero.size < 4:
            return {
                "median_noise_std": 0.0,
                "p95_noise_std": 0.0,
                "max_noise_std": 0.0,
                "noise_inconsistency_ratio": 1.0,
                "noise_splice_anomaly": 0.0,
            }
        median_std = float(np.median(nonzero))
        p95_std = float(np.percentile(nonzero, 95))
        max_std = float(nonzero.max())
        ratio = p95_std / max(median_std, 1.0)
        anomaly = 1.0 if (ratio >= 6.5 and p95_std >= 18.0) else 0.0
        return {
            "median_noise_std": round(median_std, 3),
            "p95_noise_std": round(p95_std, 3),
            "max_noise_std": round(max_std, 3),
            "noise_inconsistency_ratio": round(ratio, 3),
            "noise_splice_anomaly": anomaly,
        }

    @classmethod
    def extract_c2pa_signals(cls, image_bytes: bytes) -> bool:
        if not image_bytes:
            return False
        window = (image_bytes[:65536] + image_bytes[-16384:]).lower()
        return any(
            marker in window
            for marker in (
                b"c2pa",
                b"jumb",
                b"trainedalgorithmicmedia",
                b"compositewithtrainedalgorithmicmedia",
                b"digitalsourcetype",
                b"urn:uuid:d8fec3d6",
            )
        )

    @classmethod
    def compute_ela_metrics(cls, image_bytes: bytes, quality: int = 90) -> Dict[str, float]:
        if not image_bytes or Image is None:
            raise ValueError("Invalid image bytes")
        import numpy as np

        with Image.open(BytesIO(image_bytes)) as img:
            rgb = img.convert("RGB")
            width, height = rgb.size
            recompressed = BytesIO()
            rgb.save(recompressed, format="JPEG", quality=quality)
            recompressed.seek(0)
            with Image.open(recompressed) as resaved:
                orig_arr = np.asarray(rgb, dtype=np.float32)
                comp_arr = np.asarray(resaved.convert("RGB"), dtype=np.float32)

        diff = np.abs(orig_arr - comp_arr).mean(axis=2)
        global_mean = float(diff.mean())
        block = 16
        bh = max(1, height // block)
        bw = max(1, width // block)
        cropped = diff[: bh * block, : bw * block]
        if cropped.size >= block * block * 4:
            blocks = cropped.reshape(bh, block, bw, block).mean(axis=(1, 3)).ravel()
            median_block = float(np.median(blocks))
            p98_block = float(np.percentile(blocks, 98))
            max_block = float(blocks.max())
        else:
            median_block = global_mean
            p98_block = float(np.percentile(diff, 98))
            max_block = float(diff.max())

        localize_ratio = p98_block / max(median_block, 0.45)
        max_ratio = max_block / max(median_block, 0.45)
        return {
            "width": float(width),
            "height": float(height),
            "global_mean_ela": round(global_mean, 3),
            "median_block_ela": round(median_block, 3),
            "p98_block_ela": round(p98_block, 3),
            "max_block_ela": round(max_block, 3),
            "localized_splice_ratio": round(localize_ratio, 3),
            "max_splice_ratio": round(max_ratio, 3),
        }

    @classmethod
    def extract_metadata_signatures(cls, image_bytes: bytes) -> List[str]:
        hits: List[str] = []
        if not image_bytes or Image is None:
            return hits
        text_blobs: List[str] = []
        try:
            with Image.open(BytesIO(image_bytes)) as img:
                for k, v in (img.info or {}).items():
                    if isinstance(v, (str, bytes)):
                        val_str = v.decode("utf-8", errors="ignore") if isinstance(v, bytes) else v
                        text_blobs.append(f"{k}:{val_str[:500]}")
                exif = img.getexif()
                if exif:
                    for tag_id, val in exif.items():
                        text_blobs.append(f"{tag_id}:{str(val)[:300]}")
        except Exception:
            pass
        header_sample = image_bytes[:65536].decode("latin-1", errors="ignore")
        tail_sample = image_bytes[-16384:].decode("latin-1", errors="ignore")
        text_blobs.append(header_sample)
        text_blobs.append(tail_sample)
        joined = " ".join(text_blobs).lower()
        for sig in cls.EDITING_AND_AI_SIGNATURES:
            if sig in joined and sig not in hits:
                hits.append(sig)
        return hits

    @classmethod
    def _analyze_receipt_with_gemini(cls, image_bytes: bytes, mime_type: str = "image/png") -> Dict[str, Any]:
        from backend.app.core.config import settings
        from backend.app.services.nlp_service import NLPService

        keys = NLPService._next_gemini_keys()
        if not keys or not image_bytes:
            return {"available": False, "ocr_text": "", "inconsistencies": [], "extracted_account": None}
        model_name = settings.GEMINI_MODEL or "gemini-3.1-flash-lite-preview"
        encoded = base64.b64encode(image_bytes).decode("ascii")
        prompt = (
            "Kiểm tra ảnh chụp biên lai chuyển khoản/tin nhắn giao dịch tiếng Việt này. "
            "Tìm các dấu hiệu bất thường của bill giả hoặc ảnh do AI/chỉnh sửa tạo ra: "
            "font chữ lệch hàng hoặc khác kiểu nét ở số tiền/tên người nhận, thời gian hoặc mã giao dịch vô lý, "
            "số tiền bằng số không khớp nội dung, giao diện ngân hàng sai lệch. "
            "Trả về đúng JSON: "
            '{"ocr_text": "nội dung chữ đọc được", "extracted_account": "STK nếu có hoặc null", '
            '"inconsistencies": ["dấu hiệu bất thường cụ thể nếu có"]}'
        )
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": mime_type, "data": encoded}},
                    ]
                }
            ]
        }
        body = json.dumps(payload).encode("utf-8")
        for key in keys:
            try:
                endpoint = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent?key={key}"
                )
                req = urllib.request.Request(endpoint, data=body, headers={"Content-Type": "application/json"})
                with urllib.request.urlopen(req, timeout=10.0) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                answer = raw["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(answer[answer.find("{") : answer.rfind("}") + 1])
                return {
                    "available": True,
                    "ocr_text": str(parsed.get("ocr_text") or "").strip(),
                    "extracted_account": str(parsed["extracted_account"]).strip()
                    if parsed.get("extracted_account")
                    else None,
                    "inconsistencies": [
                        str(x) for x in (parsed.get("inconsistencies") or []) if str(x).strip()
                    ][:5],
                }
            except Exception:
                continue
        return {"available": False, "ocr_text": "", "inconsistencies": [], "extracted_account": None}

    @classmethod
    def inspect_transfer_receipt(
        cls,
        image_bytes: bytes,
        known_scam_hashes: List[str],
        mime_type: str = "image/png",
        caption_text: str = "",
        max_phash_distance: int = 10,
    ) -> Dict[str, Any]:
        if not image_bytes:
            raise ValueError("Tệp ảnh biên lai trống")
        if len(image_bytes) > cls.MAX_IMAGE_BYTES:
            raise ValueError("Tệp ảnh vượt quá giới hạn 5MB")

        phash = cls.compute_phash(image_bytes)
        phash_penalty, min_dist, matched_hash = cls.evaluate_image_similarity(phash, known_scam_hashes)
        is_duplicate = min_dist <= max_phash_distance

        ela = cls.compute_ela_metrics(image_bytes)
        spectral = cls.compute_spectral_metrics(image_bytes)
        noise = cls.compute_noise_metrics(image_bytes)
        c2pa_detected = cls.extract_c2pa_signals(image_bytes)
        signatures = cls.extract_metadata_signatures(image_bytes)
        anomalies: List[str] = []
        anomaly_score = 0.0
        ai_score = 0.0

        if c2pa_detected:
            anomalies.append("Phát hiện dấu vết Content Credentials / C2PA hoặc JUMBF trong cấu trúc tệp ảnh")
            anomaly_score += 30.0
            ai_score += 35.0

        if signatures:
            anomalies.append(
                f"Phát hiện dấu vết phần mềm chỉnh sửa / công cụ sinh ảnh trong metadata: {', '.join(signatures)}"
            )
            anomaly_score += 45.0
            ai_score += 40.0

        if ela["max_splice_ratio"] >= 11.5 and ela["max_block_ela"] >= 8.5:
            anomalies.append(
                f"Phân tích mức lỗi nén ELA phát hiện vùng cắt ghép cục bộ bất thường (tỷ lệ {ela['max_splice_ratio']}x)"
            )
            anomaly_score += 38.0
            ai_score += 20.0

        if spectral["spectral_anomaly"] > 0.0:
            anomalies.append(
                f"Phân tích phổ tần số FFT phát hiện phân bố năng lượng cao bất thường (high={spectral['high_freq_ratio']}, peak={spectral['spectral_peak_ratio']}x)"
            )
            anomaly_score += 22.0
            ai_score += 25.0

        if noise["noise_splice_anomaly"] > 0.0:
            anomalies.append(
                f"Phân tích nhiễu cảm biến Laplacian phát hiện vùng nhiễu không đồng nhất (tỷ lệ {noise['noise_inconsistency_ratio']}x)"
            )
            anomaly_score += 28.0
            ai_score += 22.0

        w, h = ela["width"], ela["height"]
        if min(w, h) < 260:
            anomalies.append("Độ phân giải ảnh biên lai quá thấp bất thường, dễ che giấu vết cắt ghép chữ số")
            anomaly_score += 18.0

        if is_duplicate:
            anomalies.append(
                f"Ảnh biên lai trùng khớp kho tang vật lừa đảo đã xác nhận (khoảng cách pHash Hamming = {min_dist})"
            )
            anomaly_score = max(anomaly_score, phash_penalty)

        qr_payload = cls.decode_qr_image(image_bytes)
        qr_info: Optional[Dict[str, Any]] = None
        if qr_payload:
            parsed_qr = cls.parse_vietqr_tlv(qr_payload)
            qr_info = {
                "raw_payload": qr_payload,
                "is_valid_vietqr": parsed_qr.is_valid,
                "bank_bin": parsed_qr.bank_bin,
                "bank_name": cls.resolve_bank_name(parsed_qr.bank_bin) if parsed_qr.is_valid else None,
                "account_number": parsed_qr.account_number,
                "amount": parsed_qr.amount,
            }
            if not parsed_qr.is_valid:
                anomalies.append("Mã QR nhúng trên ảnh biên lai sai chuẩn EMVCo / CRC-16")
                anomaly_score += 30.0

        vision_ai = cls._analyze_receipt_with_gemini(image_bytes, mime_type=mime_type)
        for inc in vision_ai["inconsistencies"]:
            anomalies.append(f"Bất thường thị giác: {inc}")
            anomaly_score += 25.0
            ai_score += 18.0

        combined_text = " ".join(part for part in (caption_text.strip(), vision_ai["ocr_text"]) if part).strip()
        for sem_issue in cls.check_receipt_semantic_consistency(combined_text):
            anomalies.append(f"Mâu thuẫn nội dung chứng từ: {sem_issue}")
            anomaly_score += 40.0

        anomaly_score = round(min(100.0, anomaly_score), 1)
        ai_likelihood_score = round(min(95.0, ai_score), 1)
        if is_duplicate or anomaly_score >= 65.0:
            verdict = "HIGH_RISK_FORGERY_OR_SCAM"
        elif anomaly_score >= 25.0 or anomalies:
            verdict = "SUSPICIOUS_ANOMALY"
        else:
            verdict = "NO_TECHNICAL_ANOMALY_DETECTED"

        return {
            "verdict": verdict,
            "anomaly_score": anomaly_score,
            "ai_likelihood_score": ai_likelihood_score,
            "c2pa_detected": c2pa_detected,
            "calculated_phash": phash,
            "is_duplicate_scam_image": is_duplicate,
            "min_hamming_distance": min_dist,
            "matched_scam_phash": matched_hash if is_duplicate else None,
            "metadata_signatures": signatures,
            "ela_metrics": ela,
            "spectral_metrics": spectral,
            "noise_metrics": noise,
            "embedded_qr": qr_info,
            "ocr_text": combined_text,
            "extracted_account": vision_ai["extracted_account"]
            or (qr_info["account_number"] if qr_info else None),
            "anomalies": anomalies,
            "balance_check_warning": (
                "Cảnh báo bắt buộc: Không giao hàng, hoàn tiền hoặc giải ngân chỉ dựa trên ảnh chụp màn hình biên lai. "
                "Luôn đăng nhập ứng dụng ngân hàng chính thức để kiểm tra biến động số dư thực tế."
            ),
        }
