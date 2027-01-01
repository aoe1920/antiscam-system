import re
import unicodedata
from typing import Any, Dict, List, Optional
from urllib.parse import urlsplit

from backend.app.core.runtime_infra import HotLookupCache
from backend.app.services.nlp_service import NLPService

BANKS_CACHE_KEY = "active_banks"
BANKS_CACHE_SEC = 60
SHORTEST, LONGEST = 4, 25
MAX_PATTERN_LENGTH = 120
MAX_LOGO_LENGTH = 500

_PIECE = re.compile(r"(?:\\d|\[[0-9A-Za-z-]+\]|[0-9A-Za-z])(?:\{(\d{1,2})(?:,(\d{1,2}))?\}|([?+*]))?")
_ALTERNATIVES = re.compile(r"\^\((?:\?:)?([^()]+)\)\$")
_TOKEN = re.compile(r"(?<![\w@./-])[0-9A-Za-z]{4,25}(?![\w@/-]|\.\w)")
_LABEL = re.compile(r"\b(?:stk|so tk|tai khoan|chuyen khoan|chuyen vao|nap vao|nhan tien|thu huong)\b")
_AMOUNT = re.compile(r"\s*(?:vnd|dong|d|k|tr|trieu|nghin|ngan(?! hang)|ty|usd)\b")
_NEAR = 60


def _lengths(sequence: str) -> Optional[tuple]:
    """(shortest, longest, free parts) of a run of characters, or None when it has anything else."""
    at = shortest = longest = free = 0
    while at < len(sequence):
        piece = _PIECE.match(sequence, at)
        if piece is None:
            return None
        low, high, mark = piece.groups()
        if mark:
            least, most = {"?": (0, 1), "+": (1, 30), "*": (0, 30)}[mark]
        else:
            least = int(low or 1)
            most = int(high or least)
        shortest, longest, free = shortest + least, longest + most, free + (least != most)
        at = piece.end()
    return shortest, longest, free


def check_pattern(pattern: str) -> str:
    """Only plain runs of digits and letters are allowed, so matching always ends at once."""
    pattern = (pattern or "").strip()
    if not pattern or len(pattern) > MAX_PATTERN_LENGTH:
        raise ValueError(f"Mẫu số tài khoản cần từ 1 đến {MAX_PATTERN_LENGTH} ký tự")
    if not (pattern.startswith("^") and pattern.endswith("$")):
        raise ValueError("Mẫu số tài khoản phải bắt đầu bằng ^ và kết thúc bằng $")
    grouped = _ALTERNATIVES.fullmatch(pattern)
    parts = (grouped.group(1) if grouped else pattern[1:-1]).split("|" if grouped else "\0")
    for part in parts:
        size = _lengths(part)
        if size is None or not part:
            raise ValueError("Mẫu số tài khoản chỉ dùng chữ, số, [0-9], \\d và số lần lặp như {8,16}")
        shortest, longest, free = size
        if free > 3 or shortest > LONGEST or longest < SHORTEST:
            raise ValueError(f"Mẫu số tài khoản phải khớp với số dài từ {SHORTEST} đến {LONGEST} ký tự")
    try:
        re.compile(pattern)
    except re.error:
        raise ValueError("Mẫu số tài khoản sai cú pháp") from None
    return pattern


def check_logo(address: str) -> str:
    address = address.strip()
    if not address:
        return ""
    try:
        parsed = urlsplit(address)
        host = parsed.hostname or ""
    except ValueError:
        parsed, host = None, ""
    plain = len(address) <= MAX_LOGO_LENGTH and not re.search(r"[\s\"'<>\\]", address)
    if not plain or parsed is None or parsed.scheme != "https" or "." not in host or parsed.username:
        raise ValueError("Đường dẫn logo phải bắt đầu bằng https:// và không có dấu cách")
    return address


def _plain(text: str) -> str:
    """Same length as the text, so positions still line up."""
    return "".join("d" if c in "đĐ" else unicodedata.normalize("NFD", c)[0].lower()[0] for c in text)


def active_banks() -> List[Dict[str, Any]]:
    hit, banks = HotLookupCache.get(BANKS_CACHE_KEY)
    if hit:
        return banks
    from backend.app.services.repositories import BankRepository

    fields = ("bin", "code", "short_name", "account_no_regex", "logo_url")
    banks = [{field: bank.get(field) for field in fields} for bank in BankRepository.list_banks()]
    HotLookupCache.set(BANKS_CACHE_KEY, banks, ttl_sec=BANKS_CACHE_SEC)
    return banks


def logo_of(bank_bin: Optional[str]) -> Optional[str]:
    return next((b["logo_url"] or None for b in active_banks() if bank_bin and b["bin"] == bank_bin.strip()), None)


def _fits(bank: Dict[str, Any], account: str) -> bool:
    try:
        pattern = check_pattern(bank["account_no_regex"] or "")
    except ValueError:
        return False
    return any(re.fullmatch(pattern, form) for form in (account, account.upper()))


def recognize(text: str, extracted: Dict[str, List[str]]) -> List[Dict[str, Optional[str]]]:
    """Accounts written next to the name of an active bank and shaped like its accounts.

    Adds to `extracted` those the general rules leave out, such as short ones or ones with letters.
    """
    text = unicodedata.normalize("NFC", text)
    plain = _plain(text)
    mentions = []
    for bank in active_banks():
        names = {_plain(str(name)) for name in (bank["short_name"], bank["code"]) if name and len(str(name)) > 2}
        for name in names:
            mentions += [(m.start(), m.end(), bank) for m in re.finditer(rf"(?<!\w){re.escape(name)}(?!\w)", plain)]
    if not mentions:
        return []

    def _closest(start: int, end: int, account: str) -> Optional[Dict[str, Any]]:
        near = [
            (max(start - m_end, m_start - end), bank)
            for m_start, m_end, bank in mentions
            if max(start - m_end, m_start - end) <= _NEAR and _fits(bank, account)
        ]
        return min(near, key=lambda item: item[0])[1] if near else None

    known = {re.sub(r"\W", "", number): number for number in extracted["bank_accounts"]}
    found: Dict[str, Dict[str, Optional[str]]] = {}
    for digits, number in known.items():
        loose = re.search(r"[ .-]?".join(map(re.escape, digits)), text)
        bank = _closest(loose.start(), loose.end(), digits) if loose else None
        if bank:
            found[number] = {"account": number, "bank_name": bank["short_name"], "logo_url": bank["logo_url"] or None}

    spoken_for = set(known) | set(extracted["phone_numbers"])
    for token in _TOKEN.finditer(text):
        account = token.group(0)
        if account in spoken_for or not re.search(r"\d", account) or re.fullmatch(r"\d{8,}", account):
            continue
        before = plain[max(0, token.start() - _NEAR) : token.start()]
        label = max((m.end() for m in _LABEL.finditer(before)), default=-1)
        other = max((m.end() for m in NLPService.NON_ACCOUNT_ID_RE.finditer(before)), default=-1)
        if label < 0 or other > label or _AMOUNT.match(plain, token.end()) or re.search(r"\b(?:ma|otp|code|pin)\W*$", before):
            continue
        bank = _closest(token.start(), token.end(), account)
        if bank:
            spoken_for.add(account)
            extracted["bank_accounts"].append(account)
            found[account] = {"account": account, "bank_name": bank["short_name"], "logo_url": bank["logo_url"] or None}
    return list(found.values())
