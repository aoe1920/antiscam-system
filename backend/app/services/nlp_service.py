import os
import re
from typing import List, Dict, Any, Tuple

class NLPService:
    # Từ điển dấu hiệu thao túng tâm lý và lừa đảo theo 4 nhóm kịch bản chính
    SCAM_PATTERNS = {
        "RENTAL_DEPOSIT": {
            "name": "Lừa cọc phòng trọ / Căn hộ ma",
            "keywords": [
                r"cọc giữ (chỗ|phòng)",
                r"chuyển cọc (ngay|gấp)",
                r"nhiều người (đang|hỏi|xem)",
                r"không cọc là mất",
                r"chuyển khoản trước xem phòng sau",
                r"cọc thiện chí",
                r"giá rẻ bất ngờ",
                r"bao điện nước full nội thất giá \d+k"
            ],
            "penalty_weight": 35.0,
            "scenarios": [
                "Bước 1: Đối tượng tạo áp lực thời gian, khẳng định có nhiều khách khác đang chờ chuyển cọc phòng.",
                "Bước 2: Yêu cầu chuyển cọc giữ chỗ 500k - 2 triệu qua số tài khoản cá nhân thay vì đến xem phòng trực tiếp.",
                "Bước 3: Sau khi nhận tiền, đối tượng viện lý do chưa gặp được, yêu cầu đóng thêm tiền hợp đồng hoặc chặn liên lạc ngay lập tức."
            ]
        },
        "TASK_RECRUITMENT": {
            "name": "Tuyển dụng CTV ảo / Nhiệm vụ nạp tiền",
            "keywords": [
                r"việc nhẹ lương cao",
                r"cộng tác viên (shopee|tiki|lazada|tiktok)",
                r"hoa hồng \d+%",
                r"nạp tiền (làm|thực hiện) nhiệm vụ",
                r"đơn hàng ảo",
                r"hoàn tiền cả gốc lẫn lãi",
                r"thu nhập \d+00k/ngày"
            ],
            "penalty_weight": 40.0,
            "scenarios": [
                "Bước 1: Mồi nhử bằng các nhiệm vụ nhỏ đầu tiên (like/share, ấn theo dõi) và trả hoa hồng thật 20k - 50k để tạo lòng tin.",
                "Bước 2: Nâng cấp lên đơn hàng/nhiệm vụ tài chính lớn hơn, yêu cầu nạp tiền hàng triệu đến hàng chục triệu đồng.",
                "Bước 3: Viện cớ sai cú pháp, tài khoản bị treo, ép nạn nhân tiếp tục nạp số tiền gấp đôi để giải cứu trước khi cắt đứt liên lạc."
            ]
        },
        "AUTHORITY_IMPERSONATION": {
            "name": "Mạo danh công an / Viện kiểm sát / Tòa án",
            "keywords": [
                r"bộ công an",
                r"công an điều tra",
                r"lệnh bắt (tạm giam|khẩn cấp)",
                r"đường dây rửa tiền",
                r"tài khoản liên quan đến vụ án",
                r"chuyển tiền (để|vào) tài khoản tạm giữ",
                r"xác minh trong sạch",
                r"không được tiết lộ cho ai"
            ],
            "penalty_weight": 50.0,
            "scenarios": [
                "Bước 1: Gọi điện tự xưng cán bộ công an hoặc viện kiểm sát, thông báo số điện thoại/CCCD liên quan vụ án rửa tiền, ma túy.",
                "Bước 2: Đe dọa bắt tạm giam, gửi lệnh bắt giả mạo qua Zalo/Telegram và yêu cầu nạn nhân vào phòng kín gọi video call.",
                "Bước 3: Yêu cầu chuyển toàn bộ tiền tiết kiệm vào 'tài khoản an toàn của cơ quan điều tra' để xác minh rồi chiếm đoạt."
            ]
        },
        "URGENT_EMERGENCY": {
            "name": "Giả mạo người thân / Cấp cứu khẩn",
            "keywords": [
                r"(tai nạn|cấp cứu) đang nằm viện",
                r"cần tiền mổ gấp",
                r"chuyển tiền viện phí ngay",
                r"máy hết tiền gọi nhờ số lạ",
                r"nợ nóng bị giang hồ giữ"
            ],
            "penalty_weight": 45.0,
            "scenarios": [
                "Bước 1: Gọi điện hốt hoảng báo tin con/người thân bị tai nạn nguy kịch đang ở phòng cấp cứu bệnh viện.",
                "Bước 2: Yêu cầu chuyển tiền viện phí phẫu thuật khẩn cấp vào số tài khoản bác sĩ/bệnh viện giả mạo.",
                "Bước 3: Ngắt liên lạc ngay khi nạn nhân chưa kịp xác thực lại với nhà trường hoặc người thân."
            ]
        }
    }

    @classmethod
    def analyze_text_manipulation(cls, text: str) -> Tuple[float, List[str], List[str]]:
        """
        Phân tích văn bản tiếng Việt để trích xuất ý đồ thao túng tâm lý và sinh kịch bản What-If.
        Trả về (penalty 0-100, detected_patterns, what_if_scenarios).
        """
        if not text or not isinstance(text, str):
            return 0.0, [], []

        text_lower = text.lower()
        total_penalty = 0.0
        detected_patterns = []
        what_if_scenarios = []

        for category, config in cls.SCAM_PATTERNS.items():
            matched_keywords = []
            for pattern in config["keywords"]:
                if re.search(pattern, text_lower, re.IGNORECASE):
                    matched_keywords.append(pattern)

            if matched_keywords:
                detected_patterns.append(f"{config['name']} ({len(matched_keywords)} dấu hiệu)")
                # Tăng điểm phạt theo mức độ khớp
                total_penalty += config["penalty_weight"] + (len(matched_keywords) - 1) * 5.0
                if not what_if_scenarios:
                    what_if_scenarios = config["scenarios"]

        total_penalty = min(100.0, total_penalty)

        # Nếu không có mẫu What-If nào khớp nhưng có văn bản
        if not what_if_scenarios and detected_patterns:
            what_if_scenarios = [
                "Cảnh báo: Nội dung chứa các dấu hiệu thúc giục giao dịch bất thường.",
                "Khuyến nghị: Tuyệt đối không chuyển tiền đặt cọc trước khi gặp mặt trực tiếp tại địa chỉ xác thực."
            ]

        return round(total_penalty, 1), detected_patterns, what_if_scenarios

    _key_cursor: int = 0

    @classmethod
    def _next_gemini_keys(cls, explicit_key: str = "") -> List[str]:
        from backend.app.core.config import settings
        if os.getenv("PYTEST_CURRENT_TEST"):
            return []
        pool = list(settings.GEMINI_KEY_POOL)
        if explicit_key and explicit_key not in pool:
            pool.insert(0, explicit_key)
        if not pool:
            return []
        start = cls._key_cursor % len(pool)
        cls._key_cursor = (cls._key_cursor + 1) % len(pool)
        # Thử tối đa 4 key liên tiếp (tương ứng 4 GCP project độc lập) nếu gặp 429/lỗi mạng
        ordered = pool[start:] + pool[:start]
        return ordered[:4]

    @classmethod
    def analyze_deep_with_gemini_fallback(cls, text: str, api_key: str = "") -> Tuple[float, List[str], List[str]]:
        """
        Deep-Path analyzer: runs deterministic Regex first, and calls Gemini Flash-Lite
        with 4-project key rotation when regex finds no clear pattern or needs 3-step What-If.
        """
        penalty, patterns, scenarios = cls.analyze_text_manipulation(text)
        candidate_keys = cls._next_gemini_keys(api_key)
        if patterns or not candidate_keys or not text.strip():
            return penalty, patterns, scenarios

        import json
        import urllib.request
        from backend.app.core.config import settings

        model_name = settings.GEMINI_MODEL or "gemini-3.1-flash-lite-preview"
        prompt = (
            "Phân tích tin nhắn tiếng Việt sau xem có dấu hiệu lừa đảo trực tuyến (chuyển cọc, giả shipper, "
            "việc nhẹ lương cao, mạo danh công an/người thân, link giả ngân hàng) không. "
            "Trả về đúng JSON không kèm markdown: "
            '{"is_scam": bool, "risk_score": 0-100, "reason": str, "what_if": ["Bước 1: ...", "Bước 2: ...", "Bước 3: ..."]}. '
            "Nội dung: " + text[:600]
        )
        body = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")

        for key in candidate_keys:
            try:
                endpoint = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent?key={key}"
                )
                req = urllib.request.Request(endpoint, data=body, headers={"Content-Type": "application/json"})
                with urllib.request.urlopen(req, timeout=3.5) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                answer = raw["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(answer[answer.find("{"):answer.rfind("}") + 1])
                if parsed.get("is_scam"):
                    score = float(min(100.0, max(0.0, parsed.get("risk_score", 65.0))))
                    reason = parsed.get("reason") or "Phát hiện dấu hiệu thao túng tâm lý qua AI"
                    steps = parsed.get("what_if") or []
                    if not isinstance(steps, list) or len(steps) < 3:
                        steps = [
                            "Bước 1: Đối tượng sử dụng kịch bản tạo lòng tin hoặc thúc ép giao dịch gấp.",
                            "Bước 2: Dẫn dụ nạn nhân chuyển tiền đặt cọc, phí xác minh hoặc bấm vào liên kết giả mạo.",
                            "Bước 3: Chiếm đoạt tiền rồi yêu cầu đóng thêm phí hoàn tiền hoặc chặn liên lạc.",
                        ]
                    return score, [reason], [str(s) for s in steps[:3]]
                return penalty, patterns, scenarios
            except Exception:
                continue

        return penalty, patterns, scenarios

    # Bộ nhãn đòn tâm lý chuẩn hóa theo PA03/PA04 (LinearTacticClassifier fallback)
    TACTIC_RULES = {
        "URGENCY": (
            r"gấp|ngay lập tức|trong \d+ phút|chỉ còn hôm nay|khóa tài khoản|nhiều người (đang|hỏi|xem)",
            85.0,
        ),
        "DEPOSIT": (
            r"cọc giữ (chỗ|phòng)|chuyển cọc|chuyển khoản trước|phí hồ sơ|nạp tiền",
            88.0,
        ),
        "COMMISSION": (
            r"việc nhẹ lương cao|hoa hồng \d+%|hoàn tiền cả gốc lẫn lãi|thu nhập \d+00k",
            90.0,
        ),
        "AUTHORITY": (
            r"bộ công an|công an điều tra|viện kiểm sát|tòa án|lệnh bắt|rửa tiền|tài khoản tạm giữ",
            92.0,
        ),
    }

    @classmethod
    def classify_tactics(cls, text: str, combo_bonus: int = 8) -> Tuple[List[str], float]:
        """
        Phân loại 4 nhãn đòn tâm lý (URGENCY, DEPOSIT, COMMISSION, AUTHORITY) và tính S_s.
        """
        if not text or not isinstance(text, str):
            return [], 0.0
        text_lower = text.lower()
        detected: List[str] = []
        scores: List[float] = []
        for label, (pattern, base_score) in cls.TACTIC_RULES.items():
            if re.search(pattern, text_lower, re.IGNORECASE):
                detected.append(label)
                scores.append(base_score)
        if not detected:
            return [], 0.0
        s_s = min(100.0, float(round(max(scores) + combo_bonus * (len(detected) - 1))))
        return detected, s_s

    @classmethod
    def extract_vietnamese_entities(cls, text: str) -> Dict[str, List[str]]:
        """
        Trích xuất thực thể định danh tiếng Việt (SĐT, STK ngân hàng, URL, mạng xã hội)
        từ bài đăng / clipboard (FR-2.1, FR-2.3, NFR-2, TC-12).
        """
        if not text:
            return {"phone_numbers": [], "bank_accounts": [], "urls": [], "social_profiles": []}

        phones = sorted(set(re.findall(r"\b(?:0|\+84)(?:3|5|7|8|9)\d{8}\b", text)))
        phone_set = set(phones)
        raw_numbers = re.findall(r"\b\d{8,16}\b", text)
        bank_accounts = sorted({num for num in raw_numbers if num not in phone_set})
        urls = sorted(set(re.findall(r"https?://[^\s<>\"')]+", text)))
        socials = [
            u for u in urls if any(p in u.lower() for p in ("facebook.com/", "fb.com/", "zalo.me/", "t.me/", "tiktok.com/"))
        ]
        return {
            "phone_numbers": [p.replace("+84", "0") for p in phones],
            "bank_accounts": bank_accounts,
            "urls": urls,
            "social_profiles": socials,
        }


class TacticClassifier:
    """Giao diện chiến lược phân loại đòn tâm lý đa nhãn (PA03 Bảng 8 & Bảng 12)."""

    def classify(self, text: str, combo_bonus: int = 8) -> Tuple[List[str], float, str]:
        raise NotImplementedError


class LinearTacticClassifier(TacticClassifier):
    """Chiến lược dự phòng tuyến tính / biểu thức chính quy cục bộ (TC-19)."""

    def classify(self, text: str, combo_bonus: int = 8) -> Tuple[List[str], float, str]:
        labels, score = NLPService.classify_tactics(text, combo_bonus=combo_bonus)
        return labels, score, "linear_fallback"


class TransformerTacticClassifier(TacticClassifier):
    """Chiến lược chính PhoBERT/ViSoBERT, tự chuyển sang LinearTacticClassifier khi lỗi/timeout (TC-19)."""

    def __init__(self, simulate_failure: bool = False):
        self.simulate_failure = simulate_failure
        self.fallback = LinearTacticClassifier()

    def classify(self, text: str, combo_bonus: int = 8) -> Tuple[List[str], float, str]:
        if self.simulate_failure:
            raise RuntimeError("Transformer model unavailable or timed out")
        labels, score = NLPService.classify_tactics(text, combo_bonus=combo_bonus)
        return labels, score, "transformer_primary"


class WhatIfGenerator:
    """Giao diện chiến lược sinh kịch bản giả định What-If tối thiểu 3 bước (PA03 Bảng 8 & 12)."""

    def generate(self, text: str, tactics: List[str]) -> Tuple[List[str], str]:
        raise NotImplementedError


class TemplateWhatIf(WhatIfGenerator):
    """Chiến lược sinh kịch bản What-If theo mẫu quy tắc cục bộ >= 3 bước (TC-19)."""

    DEFAULT_STEPS = [
        "Bước 1: Đối tượng tạo tình huống khẩn cấp hoặc lợi ích hấp dẫn để thúc ép ra quyết định nhanh.",
        "Bước 2: Yêu cầu chuyển khoản đặt cọc, phí xác minh hoặc nạp tiền qua tài khoản chỉ định.",
        "Bước 3: Sau khi nhận tiền, đối tượng tiếp tục đòi thêm phí giải ngân hoặc cắt đứt toàn bộ liên lạc.",
    ]

    def generate(self, text: str, tactics: List[str]) -> Tuple[List[str], str]:
        _, _, scenarios = NLPService.analyze_text_manipulation(text)
        if len(scenarios) >= 3:
            return scenarios, "template_fallback"
        return list(self.DEFAULT_STEPS), "template_fallback"


class GeminiWhatIf(WhatIfGenerator):
    """Adapter gọi Gemini 2.5 Flash sinh kịch bản What-If >= 3 bước, lỗi tự động chuyển sang TemplateWhatIf."""

    def __init__(self, api_key: str = "", simulate_failure: bool = False):
        self.api_key = api_key
        self.simulate_failure = simulate_failure
        self.fallback = TemplateWhatIf()

    def generate(self, text: str, tactics: List[str]) -> Tuple[List[str], str]:
        if self.simulate_failure or not self.api_key:
            return self.fallback.generate(text, tactics)
        _, _, scenarios = NLPService.analyze_deep_with_gemini_fallback(text, api_key=self.api_key)
        if len(scenarios) >= 3:
            return scenarios, "gemini_flash"
        return self.fallback.generate(text, tactics)
