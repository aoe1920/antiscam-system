import logging
import math
import re
import threading
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from enum import IntEnum
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

from backend.app.schemas.verification import ProtectionMode

logger = logging.getLogger(__name__)

MODEL_PATH = Path(__file__).resolve().parents[1] / "data" / "text_scam_model.npz"


def strip_accents(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value.replace("đ", "d").replace("Đ", "D"))
    return unicodedata.normalize("NFC", "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn"))


class TextScamModel:
    """TF-IDF + calibrated LinearSVC (the M1 recipe in PA03), evaluated with numpy only.

    One output says how much the wording resembles a scam, four more cover the PA03 tactics.
    Links are removed before scoring, in training and here, because UrlService checks them and a model
    that sees them learns "has a link" instead of "is a scam". Training imports this normalization,
    so changing it means training again.
    """

    WINDOW_CHARS = 1500
    # Shorter ordinary sentences ("Bạn nhận được sách chưa") look like the scrambled spam in the training data.
    MIN_WORDS = 8
    HEADS = ("SCAM", "URGENCY", "DEPOSIT", "COMMISSION", "AUTHORITY")
    VIEWS = (
        ("word_accented", False, False),
        ("char_accented", False, True),
        ("word_unaccented", True, False),
        ("char_unaccented", True, True),
    )

    _SUBSTITUTIONS: Tuple[Tuple[str, str], ...] = (
        (r"(?i)(?:\[(?:PHONE|SĐT|SDT)\]|<(?:PHONE_NUMBER|PHONE|sđt|số điện thoại|so dien thoai)>)", " tok_phone "),
        (r"(?i)(?:\[(?:BANK_ACC|STK)\]|<(?:BANK_ACC|STK)>)", " tok_bank_acc "),
        (r"(?i)(?:\[(?:MONEY|TIỀN|SO_TIEN)\]|<(?:MONEY|TIỀN)>)", " tok_money "),
        (r"(?i)(?:\[(?:URL|LINK|LINK_GIẢ|LINK_GIA)\]|<(?:URL|LINK|liên kết|lien ket)>)", " tok_url "),
        (r"(?i)(?:\[(?:OTP|MA_OTP)\]|<OTP>)", " tok_otp "),
        (r"(?i)(?:\[(?:DATE|NGÀY|NGAY)\]|<(?:DATE|NGÀY)>)", " tok_date "),
        (r"(?i)(?:\[(?:TIME|GIỜ|GIO)\]|<(?:TIME|GIỜ)>)", " tok_time "),
        (
            r"(?i)(?:\[(?:NAME|TÊN|TEN|EMAIL|NUMBER|POINT|ĐỊA_PHƯƠNG|DIA_PHUONG|"
            r"BIỂN_SỐ|BIEN_SO|TÊN_NGÂN_HÀNG|TEN_NGAN_HANG|TÊN_SÀN|TÊN_TRƯỜNG|TÊN_BV)\]"
            r"|<(?:tên|ten|EMAIL_ADDRESS|EMAIL|NUMBER|địa chỉ|dia chi|thương hiệu|thuong hieu)>)",
            " doi_tuong ",
        ),
        (r"(?i)\b(?:https?://|www\.)[^\s<>\"']+", " tok_url "),
        (r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", " email "),
        (
            r"(?i)\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|vn|net|org|xyz|info|vip|cc|io|invalid|top|click)"
            r"(?:/[^\s<>\"']*)?\b",
            " tok_url ",
        ),
        (
            r"(?i)\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:shop|online|site|club|bid|live|store|link|win|bond|xin|fun|icu|asia|"
            r"website|space|cloud|example|ml|tk|cf|ga|gq)\b(?:/[^\s<>\"']*)?",
            " tok_url ",
        ),
        (
            r"(?i)\b(?:[a-z0-9-]*zalo\.me\b(?:/[^\s<>\"']*)?"
            r"|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:me|co|us|de|ly|gl|app|dev|pro|tv|be)/[^\s<>\"']+)",
            " tok_url ",
        ),
        (r"(?i)\b(?:\d{1,2}|xx)[/-](?:\d{1,2}|xx)(?:[/-](?:\d{2,4}|xx))?\b", " tok_date "),
        (
            r"(?i)(?<!\d)(?:\d+(?:[.,]\d+)*\s*(?:tr\d*|triệu|trieu|nghìn|nghin|ngàn|ngan|"
            r"vnd|vnđ|usdt|usd|đồng|dong|đ)\b|\d+(?:[.,]\d+)?k\b|\d{1,3}(?:[.,]\d{3})+\s*(?:đ|d)?\b)",
            " tok_money ",
        ),
        (
            r"(?i)(?<!\d)(?:\d{1,2}\s*:\s*\d{2}|\d{1,2}h\d{0,2}\b|"
            r"\d+(?:[.,]\d+)?\s*(?:phút|phut|giờ|gio|tiếng|tieng|p)\b)",
            " tok_time ",
        ),
        (r"(?i)\b(?:mã\s*otp|ma\s*otp|otp)\s*[:#-]?\s*\d{4,8}\b", " ma tok_otp "),
        (
            r"(?i)\b(?:stk|số\s*tk|so\s*tk|tài\s*khoản|tai\s*khoan|tk)\s*[:#-]?\s*\d{6,19}\b",
            " stk tok_bank_acc ",
        ),
        (r"(?:[•*xX]{3,}\d{3,4})\b", " tok_bank_acc "),
        (
            r"(?<!\d)(?:\+?84|0)(?:3|5|7|8|9)(?:[.\-\s]?\d){8}(?!\d)|"
            r"(?<!\d)(?:1900|1800)[.\-\s]?\d{4,6}(?!\d)",
            " tok_phone ",
        ),
        (r"\b\d{9,19}\b", " tok_bank_acc "),
        (r"\[(?![AB]\])([^\s\[\]]+)\]", r" \1 "),
    )
    _COMPILED = tuple((re.compile(p), r) for p, r in _SUBSTITUTIONS)

    _instance: Optional["TextScamModel"] = None
    _load_failed = False
    _load_lock = threading.Lock()

    def __init__(self, path: Path = MODEL_PATH):
        with np.load(path, allow_pickle=False) as data:
            self.vocab: Dict[str, Dict[str, int]] = {}
            self.idf: Dict[str, np.ndarray] = {}
            self.offset: Dict[str, int] = {}
            total = 0
            for name, _, _ in self.VIEWS:
                terms = data[f"{name}_terms"].tobytes().decode("utf-8").split("\n")
                self.vocab[name] = {t: i for i, t in enumerate(terms)}
                self.idf[name] = data[f"{name}_idf"].astype(np.float64)
                self.offset[name] = total
                total += len(terms)
            self.coef = data["coef"]
            self.intercept = data["intercept"]
            self.cal_a = data["cal_a"]
            self.cal_b = data["cal_b"]
            alias = data["bank_alias_pattern"].tobytes().decode("utf-8")
        if self.coef.shape != (len(self.HEADS), total):
            raise ValueError("Text model is inconsistent: vocabulary, outputs and weights differ in size")
        self._payment_id_re = self._payment_pattern(alias)

    @staticmethod
    def _payment_pattern(alias: str) -> re.Pattern:
        bank = rf"(?:(?:ngân hàng|ngan hang|nh)\s+)?(?:{alias})"
        sep = r"\s*[:,\-]?\s*"
        return re.compile(
            rf"(?:{bank}{sep})?(?:\bstk\s+)?\btok_bank_acc\b(?:{sep}{bank})?"
            rf"|(?:\b(?:sđt|sdt|momo){sep})?\btok_phone\b(?:{sep}momo\b)?"
        )

    @classmethod
    def shared(cls) -> Optional["TextScamModel"]:
        if cls._instance is None and not cls._load_failed:
            with cls._load_lock:
                if cls._instance is None and not cls._load_failed:
                    try:
                        cls._instance = cls()
                    except Exception as exc:
                        cls._load_failed = True
                        logger.error("Text scam model unavailable, keyword rules only: %s", exc)
        return cls._instance

    @classmethod
    def _normalize(cls, text: str) -> str:
        out = unicodedata.normalize("NFC", text)
        for pattern, replacement in cls._COMPILED:
            out = pattern.sub(replacement, out)
        return re.sub(r"\s+", " ", out).strip().lower()

    def _prepare(self, text: str) -> str:
        normed = re.sub(r"\s+", " ", re.sub(r"\btok_url\b", " ", self._normalize(text))).strip()
        out, count = self._payment_id_re.subn(" ", normed)
        if not count:
            return normed
        parts = (re.sub(r"\s+", " ", part).strip(" ,:-") for part in out.split("|"))
        return self._normalize(" | ".join(part for part in parts if part))

    @staticmethod
    def _word_ngrams(text: str) -> List[str]:
        words = re.findall(r"\b\w+\b", text)
        return words + [f"{a} {b}" for a, b in zip(words, words[1:])]

    @staticmethod
    def _char_ngrams(text: str) -> List[str]:
        grams: List[str] = []
        for word in text.split():
            padded = f" {word} "
            for n in range(3, 6):
                if len(padded) <= n:
                    grams.append(padded)
                    break
                grams.extend(padded[i : i + n] for i in range(len(padded) - n + 1))
        return grams

    def _window_scores(self, text: str) -> np.ndarray:
        accented = self._prepare(text)
        if len(re.findall(r"\w+", accented)) < self.MIN_WORDS:
            return np.zeros(len(self.HEADS))
        plain = strip_accents(accented)
        decision = self.intercept.copy()
        for name, unaccented, chars in self.VIEWS:
            source = plain if unaccented else accented
            grams = self._char_ngrams(source) if chars else self._word_ngrams(source)
            vocab = self.vocab[name]
            counts = Counter(vocab[g] for g in grams if g in vocab)
            if not counts:
                continue
            idx = np.fromiter(counts.keys(), dtype=np.int64)
            tf = 1.0 + np.log(np.fromiter(counts.values(), dtype=np.float64))
            values = tf * self.idf[name][idx]
            values /= math.sqrt(float(values @ values))
            decision += self.coef[:, idx + self.offset[name]] @ values
        return 1.0 / (1.0 + np.exp(self.cal_a * decision + self.cal_b))

    def scores(self, text: str) -> Dict[str, float]:
        """Highest probability of each output over consecutive windows, so the start of a long post counts too."""
        cleaned = (text or "").strip()
        size = self.WINDOW_CHARS
        windows = [cleaned[max(0, end - size) : end] for end in range(len(cleaned), 0, -size)]
        best = np.max([self._window_scores(w) for w in windows], axis=0) if windows else np.zeros(len(self.HEADS))
        return {head: round(float(value), 4) for head, value in zip(self.HEADS, best)}


class TextLevel(IntEnum):
    NONE = 0
    NOTICE = 1
    CLEAR = 2


@dataclass(frozen=True)
class TextVerdict:
    level: TextLevel
    probability: Optional[float]
    reasons: List[str] = field(default_factory=list)
    tactics: List[str] = field(default_factory=list)
    uncertain: bool = False


@dataclass(frozen=True)
class TextThresholds:
    """Scam scores at which each step starts to count.

    keyword_floor: words such as "hoa hồng" or "bảo hiểm xã hội" are normal in real job posts, so
    keywords only count from this score. uncertain: unflagged text is sent to the LLM from here.
    tactic_floor: tactics found by the model count from here. notice, clear: the wording alone is enough.
    """

    keyword_floor: float
    uncertain: float
    tactic_floor: float
    notice: float
    clear: float


class TextFilterService:
    """Three warning levels for message text. Text alone never reaches CRITICAL and never sends SOS.

    The protection mode only moves the score thresholds. Risky requests are found the same way in both
    modes, and so are known accounts, phone numbers, images and links, which other services check.
    """

    # Chosen on out-of-fold training scores, not on the test sets.
    THRESHOLDS = {
        ProtectionMode.STRICT: TextThresholds(keyword_floor=0.05, uncertain=0.15, tactic_floor=0.30, notice=0.40, clear=0.60),
        ProtectionMode.RELAXED: TextThresholds(keyword_floor=0.30, uncertain=0.30, tactic_floor=0.50, notice=0.70, clear=0.85),
    }

    # All thresholds were picked by grouped cross-validation over the training data, never on test data.
    TACTIC_THRESHOLDS = {"URGENCY": 0.35, "DEPOSIT": 0.63, "COMMISSION": 0.47, "AUTHORITY": 0.25}
    TACTIC_REASONS = {
        "URGENCY": "Thúc ép làm nhanh hoặc dọa mất quyền lợi",
        "DEPOSIT": "Đòi chuyển tiền hoặc đóng phí trước",
        "COMMISSION": "Hứa tiền, quà hoặc lợi nhuận bất thường",
        "AUTHORITY": "Có thể mạo danh cơ quan, ngân hàng hoặc thương hiệu",
    }

    ASKS_CODE = "Xin mã OTP, mật khẩu hoặc mã thẻ"
    CODE_INTO_LINK = "Bảo nhập mã, mật khẩu hoặc giấy tờ vào đường dẫn lạ"
    REMOTE_CONTROL = "Bảo chia sẻ màn hình, bật trợ năng hoặc cài tệp ngoài kho ứng dụng"
    APP_FROM_LINK = "Bảo cài ứng dụng qua đường dẫn lạ"

    _CODE = (
        r"(?:ma (?:so )?(?:otp|xac (?:nhan|thuc|minh)|bao mat|pin|cvv|\w+ so|the)|otp|mat khau|ma pin|cvv"
        r"|ma (?:vua|moi) (?:gui |nhan )?(?:ve|den|toi))"
    )
    _PERSON = r"(?:anh|em|chi|minh|toi|ben em|ben minh|con|co|chu|bac|shop|nhan vien|can bo|ky thuat|tong dai)"
    _PRIVATE_DATA = rf"(?:{_CODE}|cccd|cmnd|can cuoc|so the|thong tin the)"
    _LINK_WORD = r"(?:link|duong dan|lien ket|trang web|website|url)"
    _WORDS = r"(?:\s+[^\s.!?;]+)"

    ASKS_CODE_RE = re.compile(
        rf"\b(?:doc|gui|nhan|chup|bao|dua|cung cap){_WORDS}{{0,5}}?\s+{_CODE}\b{_WORDS}{{0,9}}?\s+(?:cho|giup|qua|sang)\s+{_PERSON}\b"
        rf"|\b(?:doc|gui|nhan|chup|bao|dua|cho|cung cap)\s+(?:lai\s+)?(?:cho\s+|giup\s+|ho\s+)?{_PERSON}\s+(?:xin\s+)?(?:lai\s+)?{_WORDS}{{0,3}}?\s*{_CODE}\b"
        rf"|\b(?:vui long|hay|yeu cau|de nghi|can|phai){_WORDS}{{0,3}}?\s+(?:doc|cung cap|gui lai){_WORDS}{{0,5}}?\s+{_CODE}\b"
    )
    CODE_INTO_LINK_RE = re.compile(
        rf"\b(?:nhap|dien|khai bao|cung cap|cap nhat|xac nhan){_WORDS}{{0,6}}?\s+{_PRIVATE_DATA}\b"
    )
    REMOTE_CONTROL_RE = re.compile(
        r"\b(?:chia se|share) man hinh|\b(?:bat|cap|cho phep|mo)\s+(?:\w+\s+){0,2}tro nang\b"
        r"|\b(?:cai|tai|mo|bat|dung)\s+(?:\w+\s+){0,4}(?:teamviewer|anydesk|ultraviewer|(?:file|tep)?\s*\.?apk)\b"
    )
    INSTALL_APP_RE = re.compile(
        r"\b(?:cai(?: dat)?|tai(?: ve| xuong)?|download)\s+(?:\w+\s+){0,3}(?:app|ung dung|phan mem)\b"
    )
    INSTALL_APP_ACCENTED_RE = re.compile(
        r"\b(?:cài(?: đặt)?|tải(?: về| xuống)?|download)\s+(?:\w+\s+){0,3}(?:app|ứng dụng|phần mềm)\b"
    )
    APP_STORE_RE = re.compile(r"\b(?:app ?store|google ?play|ch ?play|play store)\b")
    CODE_DELIVERY_RE = re.compile(rf"\b{_CODE}\b\s*(?:\w+\s+){{0,4}}?(?:la\s+|:\s*)?(?:\d{{4,8}}\b|number\b)")
    WARNING_RE = re.compile(
        r"\b(?:canh bao|canh giac|khuyen cao|thu doan|chieu tro)\b.{0,160}?\b(?:lua dao|gia mao|gia danh|mao danh|chiem doat)\b"
    )
    NEGATION_RE = re.compile(
        r"\b(?:khong|chang|chua bao gio|tuyet doi|nghiem cam|canh giac|canh bao|chieu tro|thu doan|lua dao|gia mao)\b"
        r"|(?:^|(?<!ung)(?<!su)(?<!noi)(?<!tin)(?<!xay)(?<!ap)(?<!tac)(?<!nguoi)\s)dung\s+(?:bao gio\s+|nen\s+|vao\s+|bam\s+)?"
        r"(?:doc|gui|cung cap|chia se|cai|tai|nhap|dua|cho|lam|tin|nghe|dang)\b"
    )

    @classmethod
    def _asserted(cls, pattern: re.Pattern, clauses: Sequence[str]) -> bool:
        return any(pattern.search(c) and not cls.NEGATION_RE.search(c) for c in clauses)

    @classmethod
    def risky_requests(
        cls,
        text: str,
        urls: Sequence[str] = (),
        official_urls_only: bool = False,
        supported: bool = False,
    ) -> List[str]:
        """Requests a real bank, courier or relative should not make.

        Negated sentences, scam warnings and messages that deliver a code are ignored. An app invitation
        that only carries a URL counts when another signal supports it, because real brands send those too.
        """
        lowered = unicodedata.normalize("NFC", text or "").lower()
        accented = [c for c in re.split(r"[.!?;\n]+(?=\s|$)|\n", lowered) if c.strip()]
        plain = [re.sub(r"[^\w\s./:-]+", " ", strip_accents(c)) for c in accented]
        whole = " ".join(plain)
        if cls.WARNING_RE.search(whole):
            return []
        delivers_code = bool(cls.CODE_DELIVERY_RE.search(whole))
        strange_link = not official_urls_only and bool(urls or re.search(rf"\b{cls._LINK_WORD}\b", whole))

        found = []
        if cls._asserted(cls.REMOTE_CONTROL_RE, plain):
            found.append(cls.REMOTE_CONTROL)
        if strange_link and not delivers_code and cls._asserted(cls.CODE_INTO_LINK_RE, plain):
            found.append(cls.CODE_INTO_LINK)
        if not delivers_code and cls._asserted(cls.ASKS_CODE_RE, plain):
            found.append(cls.ASKS_CODE)
        has_accents = lowered != strip_accents(lowered)
        pattern, source = (
            (cls.INSTALL_APP_ACCENTED_RE, accented) if has_accents else (cls.INSTALL_APP_RE, plain)
        )
        installs = [p for s, p in zip(source, plain) if pattern.search(s) and not cls.NEGATION_RE.search(p)]
        if installs and strange_link and not cls.APP_STORE_RE.search(whole):
            if supported or any(re.search(rf"\b{cls._LINK_WORD}\b", p) for p in installs):
                found.append(cls.APP_FROM_LINK)
        return found

    @classmethod
    def assess(
        cls,
        text: str,
        tactics: Sequence[str],
        urls: Sequence[str] = (),
        official_urls_only: bool = False,
        mode: ProtectionMode = ProtectionMode.STRICT,
    ) -> TextVerdict:
        limits = cls.THRESHOLDS[mode]
        model = TextScamModel.shared()
        scores = model.scores(text) if model else None
        probability = scores["SCAM"] if scores else None
        p = probability or 0.0

        # All zeros means the text was too short to score, so the keywords decide alone.
        unscored = scores is None or not any(scores.values())
        counted = list(tactics) if unscored or p >= limits.keyword_floor else []
        keyword_hit = bool(counted)
        if scores and p >= limits.tactic_floor:
            counted += [t for t, tau in cls.TACTIC_THRESHOLDS.items() if scores[t] >= tau and t not in counted]

        supported = bool(counted) or p >= limits.notice
        requests = cls.risky_requests(text, urls, official_urls_only, supported)
        clear = (
            p >= limits.clear
            or len(counted) >= 2
            or (keyword_hit and p >= limits.notice)
            or cls.REMOTE_CONTROL in requests
            or cls.CODE_INTO_LINK in requests
            or (bool(requests) and supported)
        )
        if clear:
            level = TextLevel.CLEAR
        elif requests or supported:
            level = TextLevel.NOTICE
        else:
            level = TextLevel.NONE

        reasons = list(requests)
        if scores:
            reasons.extend(cls.TACTIC_REASONS[t] for t in counted if t in cls.TACTIC_REASONS)
        if p >= max(0.5, limits.notice):
            reasons.append(f"Cách viết giống tin lừa đảo ({round(p * 100)}%)")
        elif p >= limits.notice:
            reasons.append("Cách viết có vài nét giống tin lừa đảo")
        return TextVerdict(
            level=level,
            probability=probability,
            reasons=reasons,
            tactics=counted,
            uncertain=level == TextLevel.NONE and probability is not None and p >= limits.uncertain,
        )
