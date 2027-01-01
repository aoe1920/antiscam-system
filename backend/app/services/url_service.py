import json
import os
import re
import unicodedata
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from backend.app.core.pg_store import SupabasePgStore
from backend.app.services.official_domains import OfficialDomains
from backend.app.services.short_link_service import ShortLinkService


class GoogleSafeBrowsingAdapter:

    def __init__(self, api_key: Optional[str] = None, timeout_sec: float = 2.0):
        from backend.app.core.config import settings
        self.api_key = (
            api_key
            if api_key is not None
            else (settings.GOOGLE_SAFE_BROWSING_KEY or os.getenv("GOOGLE_SAFE_BROWSING_KEY", ""))
        )
        self.timeout_sec = timeout_sec

    def check_url(self, normalized_url: str, simulate_error: bool = False) -> Dict[str, Any]:
        if simulate_error:
            raise TimeoutError("Google Safe Browsing simulated timeout")
        if not self.api_key or os.getenv("PYTEST_CURRENT_TEST"):
            return {"available": False, "is_threat": False, "threat_type": None}

        endpoint = f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={self.api_key}"
        payload = {
            "client": {"clientId": "smartguard-hcmus", "clientVersion": "1.0.0"},
            "threatInfo": {
                "threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
                "platformTypes": ["ANY_PLATFORM"],
                "threatEntryTypes": ["URL"],
                "threatEntries": [{"url": normalized_url}],
            },
        }
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=self.timeout_sec) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        matches = data.get("matches") or []
        if matches:
            return {
                "available": True,
                "is_threat": True,
                "threat_type": matches[0].get("threatType", "PHISHING"),
            }
        return {"available": True, "is_threat": False, "threat_type": None}


class UrlService:

    SUSPICIOUS_TLDS = (
        ".xyz", ".top", ".click", ".buzz", ".loan", ".work", ".icu", ".shop",
        ".cfd", ".sbs", ".cyou", ".vip", ".fun", ".monster", ".rest", ".cam",
        ".pw", ".tk", ".ml", ".ga", ".cf",
    )
    OFFICIAL_DOMAINS: Tuple[str, ...] = (
        "vietcombank.com.vn",
        "vietinbank.vn",
        "bidv.com.vn",
        "agribank.com.vn",
        "mbbank.com.vn",
        "techcombank.com",
        "techcombank.com.vn",
        "tpb.vn",
        "vpbank.com.vn",
        "sacombank.com.vn",
        "acb.com.vn",
        "vib.com.vn",
        "ocb.com.vn",
        "hdbank.com.vn",
        "shb.com.vn",
        "msb.com.vn",
        "lpbank.com.vn",
        "seabank.com.vn",
        "eximbank.com.vn",
        "pvcombank.com.vn",
        "namabank.com.vn",
        "abbank.vn",
        "bacabank.vn",
        "kienlongbank.com",
        "vietabank.com.vn",
        "vietbank.com.vn",
        "baovietbank.vn",
        "ncb-bank.vn",
        "pgbank.com.vn",
        "saigonbank.com.vn",
        "shinhan.com.vn",
        "woori.com.vn",
        "hsbc.com.vn",
        "sc.com",
        "uob.com.vn",
        "cake.vn",
        "timo.vn",
        "tnex.com.vn",
        "vietqr.io",
        "vietqr.net",
        "napas.com.vn",
        "momo.vn",
        "zalopay.vn",
        "vnpay.vn",
        "shopeepay.vn",
        "viettelmoney.vn",
        "vnptpay.vn",
        "payoo.vn",
        "chinhphu.vn",
        "dichvucong.gov.vn",
        "vneid.gov.vn",
        "mps.gov.vn",
        "baohiemxahoi.gov.vn",
        "gdt.gov.vn",
        "evn.com.vn",
        "evn.at",
        "evn.bg",
        "evn.mk",
        "csgt.vn",
        "tinnhiemmang.vn",
        "khonggianmang.vn",
        "ncsc.gov.vn",
        "chongluadao.vn",
        "viettel.com.vn",
        "vietteltelecom.vn",
        "viettelpost.com.vn",
        "vnpt.com.vn",
        "vinaphone.com.vn",
        "mobifone.vn",
        "ghtk.vn",
        "giaohangtietkiem.vn",
        "ghn.vn",
        "vnpost.vn",
        "jtexpress.vn",
        "spx.vn",
        "shopee.vn",
        "lazada.vn",
        "tiki.vn",
        "sendo.vn",
        "thegioididong.com",
        "dienmayxanh.com",
        "fptshop.com.vn",
        "vietnamairlines.com",
        "vietjetair.com",
        "hcmus.edu.vn",
        "vnuhcm.edu.vn",
        "google.com",
        "google.com.vn",
        "youtube.com",
        "facebook.com",
        "fb.com",
        "messenger.com",
        "zalo.me",
        "zalopay.com.vn",
        "tiktok.com",
        "telegram.org",
        "t.me",
        "github.com",
        "microsoft.com",
        "apple.com",
        "wikipedia.org",
        "vnexpress.net",
        "tuoitre.vn",
        "thanhnien.vn",
        "viettel.vn",
        "viettelpost.vn",
        "vnpt.vn",
        "vietnampost.vn",
        "sacombank.com",
        "vnpayment.vn",
        "shopee.com",
        "shopeefood.vn",
        "zalo.vn",
        "telegram.me",
        "baochinhphu.vn",
        "dantri.com.vn",
        "vietnamnet.vn",
        "laodong.vn",
        "nld.com.vn",
        "nhandan.vn",
        "vtv.vn",
        "vtmoney.vn",
        "viettelpay.vn",
        "viettelstore.vn",
        "tv360.vn",
        "vnptmoney.vn",
        "vietlott.vn",
        "vietlottsms.vn",
    )
    BUILT_IN_OFFICIAL = frozenset(OFFICIAL_DOMAINS)
    UNSEEN_LINK_PENALTY = 40.0
    VERIFIED_APP_LINK_HOSTS: Tuple[str, ...] = (
        "viettelmoney.go.link",
        "myviettel.go.link",
        "mymobifone.page.link",
    )
    GOVERNMENT_ZONE = ".gov.vn"
    PROTECTED_BRANDS: Dict[str, Tuple[str, str]] = {
        "vietcombank": ("FAKE_BANK", "VIETCOMBANK"),
        "vcb": ("FAKE_BANK", "VIETCOMBANK"),
        "vietinbank": ("FAKE_BANK", "VIETINBANK"),
        "mbbank": ("FAKE_BANK", "MBBANK"),
        "techcombank": ("FAKE_BANK", "TECHCOMBANK"),
        "bidv": ("FAKE_BANK", "BIDV"),
        "agribank": ("FAKE_BANK", "AGRIBANK"),
        "tpbank": ("FAKE_BANK", "TPBANK"),
        "vpbank": ("FAKE_BANK", "VPBANK"),
        "sacombank": ("FAKE_BANK", "SACOMBANK"),
        "acb": ("FAKE_BANK", "ACB"),
        "hdbank": ("FAKE_BANK", "HDBANK"),
        "vib": ("FAKE_BANK", "VIB"),
        "ocb": ("FAKE_BANK", "OCB"),
        "shb": ("FAKE_BANK", "SHB"),
        "msb": ("FAKE_BANK", "MSB"),
        "lpbank": ("FAKE_BANK", "LPBANK"),
        "seabank": ("FAKE_BANK", "SEABANK"),
        "eximbank": ("FAKE_BANK", "EXIMBANK"),
        "pvcombank": ("FAKE_BANK", "PVCOMBANK"),
        "namabank": ("FAKE_BANK", "NAMABANK"),
        "abbank": ("FAKE_BANK", "ABBANK"),
        "kienlongbank": ("FAKE_BANK", "KIENLONGBANK"),
        "baovietbank": ("FAKE_BANK", "BAOVIETBANK"),
        "shinhanbank": ("FAKE_BANK", "SHINHANBANK"),
        "cakebank": ("FAKE_BANK", "CAKE"),
        "timo": ("FAKE_BANK", "TIMO"),
        "tnex": ("FAKE_BANK", "TNEX"),
        "vietqr": ("FAKE_BANK", "VIETQR"),
        "napas": ("FAKE_BANK", "NAPAS"),
        "momo": ("FAKE_BANK", "MOMO"),
        "zalopay": ("FAKE_BANK", "ZALOPAY"),
        "vnpay": ("FAKE_BANK", "VNPAY"),
        "shopeepay": ("FAKE_BANK", "SHOPEEPAY"),
        "viettelmoney": ("FAKE_BANK", "VIETTELMONEY"),
        "vnptmoney": ("FAKE_BANK", "VNPTMONEY"),
        "dichvucong": ("PHISHING", "DICHVUCONG"),
        "vneid": ("PHISHING", "VNEID"),
        "baohiemxahoi": ("PHISHING", "BHXH"),
        "vssid": ("PHISHING", "VSSID"),
        "thuedientu": ("PHISHING", "THUEDIENTU"),
        "etax": ("PHISHING", "ETAX"),
        "chinhphu": ("PHISHING", "CHINHPHU"),
        "bocongan": ("PHISHING", "BOCONGAN"),
        "evn": ("PHISHING", "EVN"),
        "tinnhiemmang": ("PHISHING", "TINNHIEMMANG"),
        "viettelpost": ("PHISHING", "VIETTELPOST"),
        "viettel": ("PHISHING", "VIETTEL"),
        "vinaphone": ("PHISHING", "VINAPHONE"),
        "mobifone": ("PHISHING", "MOBIFONE"),
        "giaohangtietkiem": ("PHISHING", "GHTK"),
        "ghtk": ("PHISHING", "GHTK"),
        "giaohangnhanh": ("PHISHING", "GHN"),
        "vietnampost": ("PHISHING", "VNPOST"),
        "jtexpress": ("PHISHING", "JTEXPRESS"),
        "shopee": ("SCAM_ECOMMERCE", "SHOPEE"),
        "lazada": ("SCAM_ECOMMERCE", "LAZADA"),
        "tiki": ("SCAM_ECOMMERCE", "TIKI"),
        "sendo": ("SCAM_ECOMMERCE", "SENDO"),
        "thegioididong": ("SCAM_ECOMMERCE", "THEGIOIDIDONG"),
        "dienmayxanh": ("SCAM_ECOMMERCE", "DIENMAYXANH"),
        "fptshop": ("SCAM_ECOMMERCE", "FPTSHOP"),
        "vietnamairlines": ("PHISHING", "VIETNAMAIRLINES"),
        "vietjetair": ("PHISHING", "VIETJETAIR"),
        "zalo": ("PHISHING", "ZALO"),
        "telegram": ("PHISHING", "TELEGRAM"),
    }
    GOVERNMENT_NAME_RE = re.compile(r"(?:^|[.-])gov[.-]")
    GOVERNMENT_ZONE_COPY_RE = re.compile(r"(?:^|[.-])gov[.-]?vn[.-]|-gov\.vn$")
    PHISHING_LURE_RE = re.compile(
        r"(?:sinh[-_]?trac[-_]?hoc|xac[-_]?thuc[-_]?tai[-_]?khoan|mo[-_]?khoa[-_]?the"
        r"|hoan[-_]?thue|phat[-_]?nguoi|huy[-_]?hoi[-_]?vien|huy[-_]?goi[-_]?cuoc"
        r"|giai[-_]?ngan[-_]?vay|thu[-_]?hoi[-_]?von|nhan[-_]?qua[-_]?tri[-_]?an"
        r"|cap[-_]?nhat[-_]?cccd|xac[-_]?minh[-_]?otp|cong[-_]?an[-_]?dieu[-_]?tra)",
        flags=re.IGNORECASE,
    )
    GENERIC_DOMAIN_TOKENS = {
        "com", "vn", "net", "org", "gov", "edu", "io", "co", "info", "biz",
        "xyz", "top", "click", "buzz", "loan", "work", "icu", "shop", "online",
        "site", "app", "web", "login", "secure", "verify", "update", "auth",
    }
    CONFUSABLE_CHAR_MAP = {
        "đ": "d", "ð": "d", "а": "a", "ɑ": "a", "α": "a", "е": "e", "є": "e",
        "і": "i", "ї": "i", "ι": "i", "ӏ": "l", "о": "o", "ο": "o", "ө": "o",
        "р": "p", "ρ": "p", "с": "c", "ϲ": "c", "у": "y", "ү": "y", "х": "x",
        "χ": "x", "к": "k", "м": "m", "т": "t", "в": "b", "н": "h", "ν": "v",
        "0": "o", "1": "i", "!": "i", "3": "e", "4": "a", "5": "s", "8": "b",
    }

    @classmethod
    def _decode_idn_domain(cls, domain: str) -> Tuple[str, str, bool]:
        raw = (domain or "").strip().lower().rstrip(".")
        if raw.startswith("www."):
            raw = raw[4:]
        if not raw:
            return "", "", False
        ascii_labels: List[str] = []
        unicode_labels: List[str] = []
        used_idn = False
        for label in raw.split("."):
            if not label:
                return raw, raw, False
            try:
                if label.startswith("xn--"):
                    uni = label.encode("ascii").decode("idna")
                    asc = label
                    used_idn = True
                elif any(ord(ch) > 127 for ch in label):
                    asc = label.encode("idna").decode("ascii")
                    uni = label
                    used_idn = True
                else:
                    asc = label
                    uni = label
            except Exception:
                asc = label
                uni = label
                if any(ord(ch) > 127 for ch in label) or label.startswith("xn--"):
                    used_idn = True
            ascii_labels.append(asc.lower())
            unicode_labels.append(uni.lower())
        return ".".join(ascii_labels), ".".join(unicode_labels), used_idn

    @classmethod
    def _visual_skeleton(cls, token: str, collapse_l_to_i: bool = False) -> str:
        lowered = token.lower().replace("rn", "m").replace("vv", "w")
        decomposed = unicodedata.normalize("NFD", lowered)
        out: List[str] = []
        for ch in decomposed:
            if unicodedata.category(ch) == "Mn":
                continue
            mapped = cls.CONFUSABLE_CHAR_MAP.get(ch, ch)
            if collapse_l_to_i and mapped == "l":
                mapped = "i"
            out.append(mapped)
        return "".join(out)

    @staticmethod
    def _damerau_levenshtein(source: str, target: str) -> int:
        if source == target:
            return 0
        len_s, len_t = len(source), len(target)
        if len_s == 0:
            return len_t
        if len_t == 0:
            return len_s
        dp = [[0] * (len_t + 1) for _ in range(len_s + 1)]
        for i in range(len_s + 1):
            dp[i][0] = i
        for j in range(len_t + 1):
            dp[0][j] = j
        for i in range(1, len_s + 1):
            for j in range(1, len_t + 1):
                cost = 0 if source[i - 1] == target[j - 1] else 1
                dp[i][j] = min(
                    dp[i - 1][j] + 1,
                    dp[i][j - 1] + 1,
                    dp[i - 1][j - 1] + cost,
                )
                if i > 1 and j > 1 and source[i - 1] == target[j - 2] and source[i - 2] == target[j - 1]:
                    dp[i][j] = min(dp[i][j], dp[i - 2][j - 2] + 1)
        return dp[len_s][len_t]

    @classmethod
    def detect_homograph_or_typosquat(
        cls,
        ascii_domain: str,
        unicode_domain: str,
        used_idn: bool,
    ) -> Optional[Dict[str, Any]]:
        raw_tokens = [
            tok
            for tok in re.split(r"[.-]+", unicode_domain)
            if tok and tok not in cls.GENERIC_DOMAIN_TOKENS
        ]
        joined_host = "".join(raw_tokens)
        candidates = list(raw_tokens)
        if joined_host and joined_host not in candidates:
            candidates.append(joined_host)

        for token in candidates:
            skel = cls._visual_skeleton(token, collapse_l_to_i=False)
            skel_li = cls._visual_skeleton(token, collapse_l_to_i=True)
            for brand_token, (b_threat, b_label) in cls.PROTECTED_BRANDS.items():
                brand_li = cls._visual_skeleton(brand_token, collapse_l_to_i=True)
                if token != brand_token and (skel == brand_token or skel_li == brand_li):
                    return {
                        "threat_type": b_threat,
                        "target_brand": b_label,
                        "penalty": 96.0 if used_idn else 94.0,
                        "homograph_detected": True,
                        "typosquat_distance": 0,
                        "matched_technique": "IDN_HOMOGRAPH" if used_idn else "VISUAL_LOOKALIKE",
                    }
                if used_idn and len(brand_token) >= 5 and brand_token in skel:
                    return {
                        "threat_type": b_threat,
                        "target_brand": b_label,
                        "penalty": 96.0,
                        "homograph_detected": True,
                        "typosquat_distance": 0,
                        "matched_technique": "IDN_HOMOGRAPH",
                    }

        best_match: Optional[Dict[str, Any]] = None
        for token in raw_tokens:
            if len(token) < 5:
                continue
            skel = cls._visual_skeleton(token, collapse_l_to_i=False)
            for brand_token, (b_threat, b_label) in cls.PROTECTED_BRANDS.items():
                b_len = len(brand_token)
                if b_len < 5 or abs(len(skel) - b_len) > 2:
                    continue
                max_dist = 2 if b_len >= 8 else 1
                first_matches = skel[0] == brand_token[0]
                transposed_head = len(skel) >= 2 and skel[0] == brand_token[1] and skel[1] == brand_token[0]
                if b_len < 8 and not (first_matches or transposed_head):
                    continue
                dist = min(
                    cls._damerau_levenshtein(token, brand_token),
                    cls._damerau_levenshtein(skel, brand_token),
                )
                if 0 < dist <= max_dist:
                    similarity = 1.0 - (dist / max(len(skel), b_len))
                    if b_len >= 8 and similarity < 0.78:
                        continue
                    candidate = {
                        "threat_type": b_threat,
                        "target_brand": b_label,
                        "penalty": 92.0 if dist == 1 else 88.0,
                        "homograph_detected": used_idn or (skel != token),
                        "typosquat_distance": dist,
                        "matched_technique": "TYPOSQUATTING",
                    }
                    if best_match is None or dist < best_match["typosquat_distance"]:
                        best_match = candidate
        return best_match

    @classmethod
    def is_whitelisted_domain(cls, domain: str) -> bool:
        asc, _, _ = cls._decode_idn_domain(domain)
        if not asc:
            return False
        return OfficialDomains.covers(asc, cls.BUILT_IN_OFFICIAL)

    @classmethod
    def _brand_matches_domain(cls, brand_token: str, domain: str) -> bool:
        if len(brand_token) <= 4:
            return re.search(rf"(?<![a-z0-9]){re.escape(brand_token)}(?![a-z0-9])", domain) is not None
        return brand_token in domain

    @classmethod
    def detect_structural_url_risk(cls, domain: str, normalized_url: str) -> Optional[Dict[str, Any]]:
        lowered_url = normalized_url.lower()
        path = urllib.parse.urlsplit(lowered_url).path or "/"
        if re.search(r"/[^/]+\.(?:apk|xapk|dex|msi|scr|bat)$", path):
            return {
                "is_malicious": True,
                "threat_type": "MALWARE_APK_DROP",
                "penalty": 96.0,
                "matched_technique": "SIDELOAD_PACKAGE_URL",
            }
        if cls.GOVERNMENT_ZONE_COPY_RE.search(domain) or (
            domain.endswith(cls.SUSPICIOUS_TLDS) and cls.GOVERNMENT_NAME_RE.search(domain)
        ):
            return {
                "is_malicious": True,
                "threat_type": "PHISHING",
                "penalty": 95.0,
                "matched_technique": "GOVERNMENT_DOMAIN_SPOOF",
            }
        if cls.PHISHING_LURE_RE.search(lowered_url):
            return {
                "is_malicious": True,
                "threat_type": "PHISHING",
                "penalty": 88.0,
                "matched_technique": "PHISHING_LURE_SLUG",
            }
        if domain.count(".") >= 4 and domain.endswith(cls.SUSPICIOUS_TLDS):
            return {
                "is_malicious": True,
                "threat_type": "PHISHING",
                "penalty": 82.0,
                "matched_technique": "DEEP_SUBDOMAIN_CHAIN",
            }
        return None

    @classmethod
    def normalize_url(cls, raw_url: str) -> Dict[str, Any]:
        cleaned = (raw_url or "").strip()
        if not cleaned or len(cleaned) > 2048 or any(ord(ch) < 32 for ch in cleaned):
            raise ValueError("Đường dẫn URL không hợp lệ")
        scheme_match = re.match(r"^([a-zA-Z][a-zA-Z0-9+.-]*):(?!\d)", cleaned)
        if scheme_match and scheme_match.group(1).lower() not in ("http", "https"):
            raise ValueError("Chỉ hỗ trợ giao thức HTTP hoặc HTTPS")
        if not cleaned.lower().startswith(("http://", "https://")):
            cleaned = "https://" + cleaned
        parsed = urllib.parse.urlsplit(cleaned)
        if parsed.username or parsed.password:
            raise ValueError("Đường dẫn URL chứa thông tin xác thực giả mạo không hợp lệ")
        raw_host = (parsed.hostname or "").lower().rstrip(".")
        ascii_domain, unicode_domain, used_idn = cls._decode_idn_domain(raw_host)
        normalized = urllib.parse.urlunsplit(
            (parsed.scheme.lower(), ascii_domain, parsed.path or "/", "", "")
        )
        return {
            "normalized_url": normalized,
            "domain": ascii_domain,
            "unicode_domain": unicode_domain,
            "is_idn": used_idn,
        }

    @classmethod
    def inspect_url(
        cls,
        raw_url: str,
        adapter: Optional[GoogleSafeBrowsingAdapter] = None,
        simulate_external_failure: bool = False,
        open_seconds: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Judges a link. A short link is judged by the page it leads to, seen within open_seconds."""
        result = cls._inspect_address(raw_url, adapter, simulate_external_failure)
        link = raw_url.strip()
        if "://" not in link:
            link = f"https://{link}"
        if not ShortLinkService.is_short_link(link):
            return result

        seen: Optional[Dict[str, Any]] = None
        destination = (
            None
            if open_seconds is not None and open_seconds <= 0
            else ShortLinkService.destination(link, open_seconds)
        )
        if destination:
            try:
                seen = cls._inspect_address(destination, adapter, simulate_external_failure)
            except ValueError:
                seen = None
        result["is_short_link"] = True
        result["destination_domain"] = seen["domain"] if seen else None
        result["destination_url"] = seen["normalized_url"] if seen else None
        if seen is None:
            result["url_penalty"] = max(result["url_penalty"], cls.UNSEEN_LINK_PENALTY)
            result["is_partial_result"] = True
            result["note"] = "Link rút gọn, chưa xem được trang đích"
            return result
        # The short domain is shared by everyone, so what is known about it says little about this one link.
        official = cls.is_whitelisted_domain(seen["domain"]) and result["matched_technique"] != "GOOGLE_SAFE_BROWSING"
        own_risk = (result["is_malicious"], result["url_penalty"])
        if official or (seen["is_malicious"], seen["url_penalty"]) >= own_risk:
            kept = ("normalized_url", "domain", "unicode_domain")
            result.update({key: value for key, value in seen.items() if key not in kept})
        return result

    @classmethod
    def _inspect_address(
        cls,
        raw_url: str,
        adapter: Optional[GoogleSafeBrowsingAdapter] = None,
        simulate_external_failure: bool = False,
    ) -> Dict[str, Any]:
        info = cls.normalize_url(raw_url)
        domain = info["domain"]
        unicode_domain = info["unicode_domain"]
        used_idn = bool(info["is_idn"])
        normalized_url = info["normalized_url"]
        if not domain or "." not in domain:
            raise ValueError("Đường dẫn URL không hợp lệ")

        if cls.is_whitelisted_domain(domain):
            return {
                "normalized_url": normalized_url,
                "domain": domain,
                "unicode_domain": unicode_domain,
                "is_malicious": False,
                "threat_type": None,
                "target_brand": None,
                "url_penalty": 0.0,
                "homograph_detected": False,
                "typosquat_distance": None,
                "matched_technique": None,
                "is_partial_result": False,
                "note": "Tên miền chính thống nằm trong danh sách an toàn đã xác thực",
            }

        is_malicious = False
        threat_type: Optional[str] = None
        target_brand: Optional[str] = None
        penalty = 0.0
        homograph_detected = False
        typosquat_distance: Optional[int] = None
        matched_technique: Optional[str] = None

        recorded = SupabasePgStore.find_malicious_domain(domain)
        if recorded is not None:
            is_malicious = True
            threat_type = recorded["threat_type"]
            target_brand = recorded["target_brand"]
            penalty = 100.0
            matched_technique = "BLACKLIST_DB"
        elif not domain.endswith(cls.GOVERNMENT_ZONE):
            is_app_link = domain in cls.VERIFIED_APP_LINK_HOSTS
            for brand_token, (b_threat, b_label) in cls.PROTECTED_BRANDS.items():
                if not is_app_link and cls._brand_matches_domain(brand_token, domain):
                    is_malicious = True
                    threat_type = b_threat
                    target_brand = b_label
                    penalty = 95.0
                    matched_technique = "BRAND_SUBDOMAIN_SPOOF"
                    break
            if not is_malicious and not is_app_link:
                spoof = cls.detect_homograph_or_typosquat(domain, unicode_domain, used_idn)
                if spoof is not None:
                    is_malicious = True
                    threat_type = spoof["threat_type"]
                    target_brand = spoof["target_brand"]
                    penalty = float(spoof["penalty"])
                    homograph_detected = bool(spoof["homograph_detected"])
                    typosquat_distance = spoof["typosquat_distance"]
                    matched_technique = spoof["matched_technique"]
            if not is_malicious:
                structural = cls.detect_structural_url_risk(domain, normalized_url)
                if structural is not None:
                    is_malicious = bool(structural["is_malicious"])
                    threat_type = structural["threat_type"]
                    penalty = float(structural["penalty"])
                    matched_technique = structural["matched_technique"]
            if not is_malicious and domain.endswith(cls.SUSPICIOUS_TLDS):
                threat_type = "SUSPICIOUS_TLD"
                penalty = 45.0
                matched_technique = "SUSPICIOUS_TLD"

        gsb = adapter or GoogleSafeBrowsingAdapter()
        is_partial = False
        note = "Đã kiểm tra đầy đủ"
        try:
            ext = gsb.check_url(normalized_url, simulate_error=simulate_external_failure)
            if ext.get("is_threat"):
                is_malicious = True
                threat_type = ext.get("threat_type") or "PHISHING"
                penalty = max(penalty, 100.0)
                matched_technique = matched_technique or "GOOGLE_SAFE_BROWSING"
            elif not ext.get("available"):
                is_partial = True
                note = "Chỉ đối chiếu danh sách cục bộ (chưa cấu hình khóa Google Safe Browsing)"
        except Exception:
            is_partial = True
            note = "Kết quả chưa đầy đủ: Dịch vụ Google Safe Browsing tạm thời gián đoạn, đã đối chiếu danh sách đen cục bộ"

        return {
            "normalized_url": normalized_url,
            "domain": domain,
            "unicode_domain": unicode_domain,
            "is_malicious": is_malicious,
            "threat_type": threat_type,
            "target_brand": target_brand,
            "url_penalty": penalty,
            "homograph_detected": homograph_detected,
            "typosquat_distance": typosquat_distance,
            "matched_technique": matched_technique,
            "is_partial_result": is_partial,
            "note": note,
        }
