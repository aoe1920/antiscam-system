import os
import re
import unicodedata
from typing import List, Dict, Any, Tuple

from backend.app.services.short_link_service import ShortLinkService
from backend.app.services.url_service import UrlService

_HOST_LABEL = r"[^\W_](?:[\w-]{0,61}[^\W_])?"

class NLPService:
    BARE_DOMAIN_RE = re.compile(
        rf"(?<![\w@./])(?<!\w-)((?:{_HOST_LABEL}\.){{1,8}})"
        r"(com|vn|net|org|info|biz|xyz|icu|cfd|sbs|cyou|buzz|monster"
        r"|top|click|shop|site|online|store|app|live|link|vip|work|fun|rest|cam|loan|me|io|co|cc|pw|tk|ml|ga|cf)"
        r"(?::\d{2,5})?(/[^\s<>\"')]*)?(?![\w@]|-\w)(?!\.\w)",
        flags=re.IGNORECASE,
    )
    SHORT_LINK_RE = re.compile(
        r"(?<![\w@./-])(?:" + "|".join(re.escape(host) for host in sorted(ShortLinkService.HOSTS)) + r")/[^\s<>\"')”’]+",
        flags=re.IGNORECASE,
    )
    UNAMBIGUOUS_TLDS = {"com", "vn", "net", "org", "info", "biz", "xyz", "icu", "cfd", "sbs", "cyou", "buzz", "monster"}
    SENTENCE_WORD_TLDS = {"shop", "app", "link", "me", "co", "cam", "tk", "ga", "cf"}
    INNER_SUFFIXES = {"com", "vn", "net", "org", "gov", "edu"}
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
    def analyze_text_manipulation(cls, text: str, use_ml: bool = True) -> Tuple[float, List[str], List[str]]:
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
                total_penalty += config["penalty_weight"] + (len(matched_keywords) - 1) * 5.0
                if not what_if_scenarios:
                    what_if_scenarios = config["scenarios"]

        total_penalty = min(100.0, total_penalty)

        from backend.app.services.ml_classifier_service import VietnameseScamMLClassifier
        ml_pred = VietnameseScamMLClassifier.predict(text) if use_ml else {"is_scam": False}
        if ml_pred["is_scam"] and not cls.NEGATED_DEPOSIT_RE.search(text_lower):
            ml_label = f"ML: {ml_pred['label_name']} ({int(round(ml_pred['scam_probability'] * 100))}%)"
            detected_patterns.append(ml_label)
            total_penalty = min(100.0, max(total_penalty, float(ml_pred["penalty"])))
            if not what_if_scenarios:
                what_if_scenarios = list(ml_pred["what_if_scenarios"])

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
        ordered = pool[start:] + pool[:start]
        return ordered[:4]

    @classmethod
    def analyze_deep_with_gemini_fallback(
        cls, text: str, api_key: str = "", use_ml: bool = True, allow_llm: bool = True
    ) -> Tuple[float, List[str], List[str]]:
        penalty, patterns, scenarios = cls.analyze_text_manipulation(text, use_ml=use_ml)
        candidate_keys = cls._next_gemini_keys(api_key) if allow_llm else []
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

    TACTIC_RULES = {
        "URGENCY": (
            r"(?:chuyển|nộp|đóng|thanh toán|xử lý|xác minh|liên hệ)(?:\s+[^\s,.!?;]+){0,3}\s+gấp"
            r"|cấp cứu(?:\s+gấp)?|phẫu thuật\s+cấp cứu|tai nạn giao thông nghiêm trọng|sự cố khẩn cấp"
            r"|ngay lập tức|ngay bây giờ|trong\s+\d+\s*(?:phút|giờ)|chỉ còn hôm nay|sát giờ"
            r"|nhiều người\s+(?:đang\s+)?(?:hỏi|xem)|hối thúc|(?:gây\s+)?áp lực thời gian"
            r"|(?:gây\s+)?sức ép|khống chế tâm lý|hoảng loạn|hoảng sợ|bắt cóc"
            r"|khóa tài khoản|sẽ cắt điện|cắt điện trong thời gian tới|sẽ bị bắt",
            85.0,
        ),
        "DEPOSIT": (
            r"cọc giữ\s+(?:chỗ|phòng)|đặt cọc|chuyển cọc|phí giữ chỗ"
            r"|ứng\s+(?:trước\s+)?tiền|thanh toán\s+(?:tiền\s+)?trước|chuyển\s+(?:khoản\s+|tiền\s+)?trước|đóng trước"
            r"|đóng\s+(?:chi\s+)?phí|phí\s+(?:hồ sơ|hỗ trợ|vận chuyển|hải quan|xác minh|giải ngân)"
            r"|nạp\s+(?:thêm\s+)?tiền|đóng thêm tiền|chuyển khoản thêm|mua\s+(?:mã nhiệm vụ|đơn hàng ảo)"
            r"|tài khoản doanh nghiệp có số dư"
            r"|chuyển\s+(?:toàn bộ\s+|gấp\s+)?\d+\s*(?:triệu|tỷ|nghìn|ngàn|đồng)"
            r"|chuyển khoản nhiều lần[^.!?;]{0,60}xác minh|chuyển tiền ngay",
            88.0,
        ),
        "COMMISSION": (
            r"việc nhẹ lương cao|hoa hồng|hoàn tiền cả gốc lẫn lãi|thu nhập\s+\d+\s*00k"
            r"|tuyển cộng tác viên online|mã nhiệm vụ|đơn hàng ảo",
            90.0,
        ),
        "AUTHORITY": (
            r"bộ công an|công an\s+(?:điều tra|phường|thành phố|tỉnh|quận|huyện)|cán bộ công an|cơ quan công an"
            r"|cảnh sát giao thông|học viện an ninh|viện kiểm sát|tòa án|lệnh bắt|rửa tiền|tài khoản tạm giữ"
            r"|chi cục thuế|cục thuế|sở giao thông|đại sứ quán|bảo hiểm xã hội|nhân viên điện lực"
            r"|(?:mạo danh|giả danh|giả mạo|tự xưng)\s+(?:cơ quan|cán bộ|thiếu tướng|đại tá|nhân viên giao hàng)",
            92.0,
        ),
    }

    NEGATED_DEPOSIT_RE = re.compile(
        r"không\s+(?:phải\s+|cần\s+)?(?:đóng|nộp|chuyển|thanh toán|mất|thu|phát sinh)[^.!?;,\n]{0,80}(?:phí|cọc|tiền)"
        r"|ký hợp đồng\s+(?:công chứng|giấy)[^.!?;,\n]{0,80}đặt cọc"
        r"|đã\s+(?:được\s+)?thanh toán\s+trước",
        flags=re.IGNORECASE,
    )

    ACCOUNT_CONTEXT_RE = re.compile(
        r"\b(?:stk|so tk|tai khoan|ngan hang|thu huong|nhan tien|chuyen khoan|chuyen vao|nap vao"
        r"|vietcombank|vietinbank|bidv|mbbank|techcombank|agribank|acb|tpbank|vpbank|sacombank)\b"
    )

    NON_ACCOUNT_ID_RE = re.compile(
        r"\b(?:don hang|van don|hoa don|bien lai|ho so|giao dich|cccd|cmnd|can cuoc"
        r"|ma so thue|mst|hop dong|cong van|kien hang|otp|ma xac thuc|ma xac nhan)\b"
    )

    GROUPED_ACCOUNT_RE = re.compile(
        r"(?<![\d+])(?<!\d[ .,:/-])"
        r"(?:\d{3,7}([ .-])\d{3,7}(?:\1\d{3,7})*|\d{4}([ .-])\d{4}(?:\2\d{4})*\2\d{1,2})"
        r"(?![ .,:/-]?\d)"
    )
    GROUPED_AMOUNT_OR_YEARS_RE = re.compile(
        r"\d{3}(?:\.\d{3})+|\d{3}(?:([ -])\d{3})*[ -]000|(?:19|20)\d\d\D(?:19|20)\d\d"
    )
    GROUPED_PHONE_RE = re.compile(r"1[89]00\d{4}(?:\d{2})?|0084\d{9}")
    GROUPED_OTHER_CONTEXT_RE = re.compile(
        r"\b(?:hotline|t[ổo]ng [đd][àa]i|s[ốo] ti[ềe]n)\b|\bm[ãa]\b(?=(?:\W+\w+){0,3}\W*$)", flags=re.IGNORECASE
    )
    ACCOUNT_LABEL_RE = re.compile(r"\b(?:stk|so tk|so tai khoan)\b\D*$")
    CURRENCY_AFTER_RE = re.compile(r"\s*(?:vnd|dong|d|k|tr|trieu|nghin|ngan|ty|usd)\b")
    CODE_WORD_RE = re.compile(r"\b(?:otp|ma|code|pin)\b")

    @staticmethod
    def _strip_accents(value: str) -> str:
        decomposed = unicodedata.normalize("NFD", value.lower().replace("đ", "d"))
        return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")

    @classmethod
    def classify_tactics(cls, text: str, combo_bonus: int = 8) -> Tuple[List[str], float]:
        if not text or not isinstance(text, str):
            return [], 0.0
        text_lower = text.lower()
        deposit_sanitized = cls.NEGATED_DEPOSIT_RE.sub(" ", text_lower)
        detected: List[str] = []
        scores: List[float] = []
        for label, (pattern, base_score) in cls.TACTIC_RULES.items():
            target_text = deposit_sanitized if label == "DEPOSIT" else text_lower
            if re.search(pattern, target_text, re.IGNORECASE):
                detected.append(label)
                scores.append(base_score)
        if not detected:
            return [], 0.0
        s_s = min(100.0, float(round(max(scores) + combo_bonus * (len(detected) - 1))))
        return detected, s_s

    @classmethod
    def matched_phrases(cls, text: str, tactics: List[str]) -> List[str]:
        """The words of the message that gave each tactic, in the order they appear."""
        without_negated = cls.NEGATED_DEPOSIT_RE.sub(lambda m: " " * len(m.group(0)), text or "")
        patterns = [cls.TACTIC_RULES[tactic][0] for tactic in tactics if tactic in cls.TACTIC_RULES]
        if patterns:
            patterns += [keyword for scam in cls.SCAM_PATTERNS.values() for keyword in scam["keywords"]]
        found: Dict[int, str] = {}
        for pattern in patterns:
            for match in re.finditer(pattern, without_negated, re.IGNORECASE):
                phrase = re.sub(r"\s+", " ", match.group(0)).strip()
                if len(phrase) > len(found.get(match.start(), "")):
                    found[match.start()] = phrase
        phrases = [found[start] for start in sorted(found)]
        return [p for p in dict.fromkeys(phrases) if not any(p != other and p in other for other in phrases)]

    @classmethod
    def _is_link_without_scheme(cls, host: str, tld: str, path: str) -> bool:
        labels = host.lower().rstrip(".").split(".")
        if not re.search(r"[^\W\d_]", labels[-1]):
            return False
        if tld.lower() in cls.UNAMBIGUOUS_TLDS or re.search(r"[\d-]", host) or len(path) >= 2:
            return True
        if not (tld.islower() or (tld.isupper() and host.isupper())):
            return False
        if labels[-1] not in cls.INNER_SUFFIXES and cls.INNER_SUFFIXES.intersection(labels[1:-1]):
            return True
        if tld.lower() in cls.SENTENCE_WORD_TLDS:
            return False
        if len(labels) >= 2 and len(labels[-1]) >= 4:
            return True
        return any(UrlService._brand_matches_domain(brand, host.lower()) for brand in UrlService.PROTECTED_BRANDS)

    @classmethod
    def _find_grouped_accounts(cls, text: str, ascii_text: str) -> List[Tuple[int, int, str]]:
        found: List[Tuple[int, int, str]] = []
        for m in cls.GROUPED_ACCOUNT_RE.finditer(re.sub(r"[^\S\r\n]", " ", text)):
            start, end = m.start(), m.end()
            num = re.sub(r"\D", "", m.group(0))
            if not 8 <= len(num) <= 16 or cls.GROUPED_AMOUNT_OR_YEARS_RE.fullmatch(m.group(0)):
                continue
            before = ascii_text[max(0, start - 48) : start]
            after = ascii_text[end : end + 24]
            pos_acc = max((cm.end() for cm in cls.ACCOUNT_CONTEXT_RE.finditer(before)), default=-1)
            others = [cm.end() for cm in cls.NON_ACCOUNT_ID_RE.finditer(before)]
            others += [cm.end() for cm in cls.GROUPED_OTHER_CONTEXT_RE.finditer(text[max(0, start - 48) : start])]
            pos_non = max(others, default=-1)
            if pos_non > pos_acc or (before[-1:].isalnum() and pos_acc < len(before)):
                continue
            if not cls.ACCOUNT_LABEL_RE.search(before):
                if cls.GROUPED_PHONE_RE.fullmatch(num) or cls.CURRENCY_AFTER_RE.match(after):
                    continue
                has_context = pos_acc >= 0 or cls.ACCOUNT_CONTEXT_RE.search(after)
                if len(num) == 8 and (not has_context or cls.CODE_WORD_RE.search(before + " " + after)):
                    continue
            found.append((start, end, num))
        return found

    @classmethod
    def extract_vietnamese_entities(cls, text: str) -> Dict[str, List[str]]:
        if not text:
            return {"phone_numbers": [], "bank_accounts": [], "urls": [], "social_profiles": []}

        text = unicodedata.normalize("NFC", text)
        taken = bytearray(len(text))
        bare_links = bytearray(len(text))
        url_set = set()
        for m in re.finditer(r"(?:https?://|(?<![A-Za-z0-9@:/])www\.)[^\s<>\"')”’]+", text, flags=re.IGNORECASE):
            taken[m.start() : m.end()] = b"\x01" * (m.end() - m.start())
            cleaned_url = m.group(0).rstrip(".,;:!?)]}”’\"")
            if cleaned_url:
                url_set.add(cleaned_url)
        for m in cls.BARE_DOMAIN_RE.finditer(text):
            if 1 in taken[m.start() : m.end()]:
                continue
            if not cls._is_link_without_scheme(m.group(1), m.group(2), m.group(3) or ""):
                continue
            bare_links[m.start() : m.end()] = b"\x01" * (m.end() - m.start())
            url_set.add(m.group(0).rstrip(".,;:!?)]}"))
        for m in cls.SHORT_LINK_RE.finditer(text):
            if 1 not in taken[m.start() : m.end()] and 1 not in bare_links[m.start() : m.end()]:
                bare_links[m.start() : m.end()] = b"\x01" * (m.end() - m.start())
                url_set.add(m.group(0).rstrip(".,;:!?)]}"))
        urls = sorted(url_set)

        socials = sorted(
            u
            for u in urls
            if any(p in u.lower() for p in ("facebook.com/", "fb.com/", "zalo.me/", "t.me/", "tiktok.com/"))
        )

        without_links = "".join("_" if t or b else ch for ch, t, b in zip(text, taken, bare_links))
        phone_set = set()
        phone_pattern = r"(?<![\w+])(?:\+84|0)(?:[\s.\-]?\d){9,10}(?!\d)"
        for m in re.finditer(phone_pattern, text):
            start, end = m.start(), m.end()
            if 1 in taken[start:end]:
                continue
            raw_digits = re.sub(r"\D", "", m.group(0))
            norm_phone = ("0" + raw_digits[2:]) if m.group(0).startswith("+84") else raw_digits
            if not re.fullmatch(r"0(?:(?:3|5|7|8|9)\d{8}|2\d{8,9})", norm_phone):
                continue
            taken[start:end] = b"\x01" * (end - start)
            phone_set.add(norm_phone)
        phones = sorted(phone_set)

        ascii_text = cls._strip_accents(text)
        bank_set = set()
        without_phones = "".join("_" if t else ch for ch, t in zip(without_links, taken))
        grouped = cls._find_grouped_accounts(without_phones, ascii_text)
        grouped += [
            found
            for found in cls._find_grouped_accounts(without_links, ascii_text)
            if 1 in taken[found[0] : found[1]] and cls.ACCOUNT_LABEL_RE.search(ascii_text[max(0, found[0] - 48) : found[0]])
        ]
        for start, end, num in grouped:
            taken[start:end] = b"\x01" * (end - start)
            if num not in phone_set:
                bank_set.add(num)
        for m in re.finditer(r"(?<![\d+])(?<!\d[./-])\d{6,19}(?![./-]?\d)", text):
            start, end = m.start(), m.end()
            if 1 in taken[start:end]:
                continue
            num = m.group(0)
            if num in phone_set:
                continue
            before = ascii_text[max(0, start - 48) : start]
            after = ascii_text[end : min(len(ascii_text), end + 24)]
            pos_acc = max((cm.end() for cm in cls.ACCOUNT_CONTEXT_RE.finditer(before)), default=-1)
            pos_non = max((cm.end() for cm in cls.NON_ACCOUNT_ID_RE.finditer(before)), default=-1)
            generic_code = bool(re.search(r"\b(?:co ma|ma so|ma)\s*(?:la\s*)?:?\s*$", before)) and pos_acc < 0
            if pos_non > pos_acc or generic_code:
                continue
            if len(num) < 8:
                if pos_acc < 0 and not cls.ACCOUNT_CONTEXT_RE.search(after):
                    continue
            elif len(num) > 16 and pos_acc < 0:
                continue
            bank_set.add(num)

        return {
            "phone_numbers": phones,
            "bank_accounts": sorted(bank_set),
            "urls": urls,
            "social_profiles": socials,
        }


class TacticClassifier:

    def classify(self, text: str, combo_bonus: int = 8) -> Tuple[List[str], float, str]:
        raise NotImplementedError


class LinearTacticClassifier(TacticClassifier):

    def classify(self, text: str, combo_bonus: int = 8) -> Tuple[List[str], float, str]:
        labels, score = NLPService.classify_tactics(text, combo_bonus=combo_bonus)
        return labels, score, "linear_fallback"


class TransformerTacticClassifier(TacticClassifier):

    def __init__(self, simulate_failure: bool = False):
        self.simulate_failure = simulate_failure
        self.fallback = LinearTacticClassifier()

    def classify(self, text: str, combo_bonus: int = 8) -> Tuple[List[str], float, str]:
        if self.simulate_failure:
            raise RuntimeError("Transformer model unavailable or timed out")
        labels, score = NLPService.classify_tactics(text, combo_bonus=combo_bonus)
        return labels, score, "transformer_primary"


class WhatIfGenerator:

    def generate(self, text: str, tactics: List[str]) -> Tuple[List[str], str]:
        raise NotImplementedError


class TemplateWhatIf(WhatIfGenerator):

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
