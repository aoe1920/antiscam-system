from io import BytesIO
import re
from typing import Optional, List, Tuple
from backend.app.schemas.verification import VietQRData

try:
    from PIL import Image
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
        url_match = re.search(r"vietqr\.io/image/(\d+)-([A-Za-z0-9]+)", payload, re.IGNORECASE)
        if url_match:
            bank_bin = url_match.group(1)
            account_no = url_match.group(2)
            return VietQRData(
                is_valid=True,
                bank_bin=bank_bin,
                account_number=account_no,
                raw_payload=payload
            )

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

                if tag == "38":
                    has_tag_38 = True
                    if not cls._parse_merchant_account_info(val, result):
                        return VietQRData(is_valid=False, raw_payload=payload)
                elif tag == "54":
                    try:
                        parsed_amount = float(val)
                        if parsed_amount < 0:
                            return VietQRData(is_valid=False, raw_payload=payload)
                        result.amount = parsed_amount
                    except ValueError:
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
        if aid is not None and aid != "A000000727":
            return False
        return bool(result.bank_bin and result.account_number)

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

        with Image.open(BytesIO(image_bytes)) as img:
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
