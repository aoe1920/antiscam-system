import json
import os
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional, Tuple

from backend.app.core.pg_store import SupabasePgStore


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

    SUSPICIOUS_TLDS = (".xyz", ".top", ".click", ".buzz", ".loan", ".work", ".icu", ".shop")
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
        "vietqr.io",
        "vietqr.net",
        "napas.com.vn",
        "momo.vn",
        "zalopay.vn",
        "vnpay.vn",
        "chinhphu.vn",
        "dichvucong.gov.vn",
        "vneid.gov.vn",
        "mps.gov.vn",
        "tinnhiemmang.vn",
        "khonggianmang.vn",
        "ncsc.gov.vn",
        "chongluadao.vn",
        "shopee.vn",
        "lazada.vn",
        "tiki.vn",
        "sendo.vn",
        "hcmus.edu.vn",
        "vnuhcm.edu.vn",
        "google.com",
        "google.com.vn",
        "youtube.com",
        "facebook.com",
        "zalo.me",
        "github.com",
        "microsoft.com",
        "apple.com",
        "wikipedia.org",
        "vnexpress.net",
        "tuoitre.vn",
        "thanhnien.vn",
    )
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
        "vietqr": ("FAKE_BANK", "VIETQR"),
        "napas": ("FAKE_BANK", "NAPAS"),
        "zalopay": ("FAKE_BANK", "ZALOPAY"),
        "vnpay": ("FAKE_BANK", "VNPAY"),
        "dichvucong": ("PHISHING", "DICHVUCONG"),
        "vneid": ("PHISHING", "VNEID"),
        "shopee": ("SCAM_ECOMMERCE", "SHOPEE"),
        "lazada": ("SCAM_ECOMMERCE", "LAZADA"),
    }

    @classmethod
    def is_whitelisted_domain(cls, domain: str) -> bool:
        host = (domain or "").strip().lower().rstrip(".")
        if host.startswith("www."):
            host = host[4:]
        if not host:
            return False
        return any(host == safe or host.endswith(f".{safe}") for safe in cls.OFFICIAL_DOMAINS)

    @classmethod
    def _brand_matches_domain(cls, brand_token: str, domain: str) -> bool:
        if len(brand_token) <= 3:
            return re.search(rf"(?<![a-z0-9]){re.escape(brand_token)}(?![a-z0-9])", domain) is not None
        return brand_token in domain

    @classmethod
    def normalize_url(cls, raw_url: str) -> Dict[str, str]:
        cleaned = raw_url.strip()
        if not cleaned.startswith(("http://", "https://")):
            cleaned = "https://" + cleaned
        parsed = urllib.parse.urlsplit(cleaned)
        domain = (parsed.hostname or "").lower().rstrip(".")
        if domain.startswith("www."):
            domain = domain[4:]
        normalized = urllib.parse.urlunsplit(
            (parsed.scheme.lower(), domain, parsed.path or "/", "", "")
        )
        return {"normalized_url": normalized, "domain": domain}

    @classmethod
    def inspect_url(
        cls,
        raw_url: str,
        adapter: Optional[GoogleSafeBrowsingAdapter] = None,
        simulate_external_failure: bool = False,
    ) -> Dict[str, Any]:
        info = cls.normalize_url(raw_url)
        domain = info["domain"]
        normalized_url = info["normalized_url"]
        if not domain or "." not in domain:
            raise ValueError("Đường dẫn URL không hợp lệ")

        if cls.is_whitelisted_domain(domain):
            return {
                "normalized_url": normalized_url,
                "domain": domain,
                "is_malicious": False,
                "threat_type": None,
                "target_brand": None,
                "url_penalty": 0.0,
                "is_partial_result": False,
                "note": "Tên miền chính thống nằm trong danh sách an toàn đã xác thực",
            }

        is_malicious = False
        threat_type: Optional[str] = None
        target_brand: Optional[str] = None
        penalty = 0.0

        recorded = SupabasePgStore.find_malicious_domain(domain)
        if recorded is not None:
            is_malicious = True
            threat_type = recorded["threat_type"]
            target_brand = recorded["target_brand"]
            penalty = 100.0
        else:
            for brand_token, (b_threat, b_label) in cls.PROTECTED_BRANDS.items():
                if cls._brand_matches_domain(brand_token, domain):
                    is_malicious = True
                    threat_type = b_threat
                    target_brand = b_label
                    penalty = 95.0
                    break
            if not is_malicious and domain.endswith(cls.SUSPICIOUS_TLDS):
                threat_type = "SUSPICIOUS_TLD"
                penalty = 45.0

        gsb = adapter or GoogleSafeBrowsingAdapter()
        is_partial = False
        note = "Đã kiểm tra đầy đủ"
        try:
            ext = gsb.check_url(normalized_url, simulate_error=simulate_external_failure)
            if ext.get("is_threat"):
                is_malicious = True
                threat_type = ext.get("threat_type") or "PHISHING"
                penalty = max(penalty, 100.0)
            elif not ext.get("available"):
                is_partial = True
                note = "Chỉ đối chiếu danh sách cục bộ (chưa cấu hình khóa Google Safe Browsing)"
        except Exception:
            is_partial = True
            note = "Kết quả chưa đầy đủ: Dịch vụ Google Safe Browsing tạm thời gián đoạn, đã đối chiếu danh sách đen cục bộ"

        return {
            "normalized_url": normalized_url,
            "domain": domain,
            "is_malicious": is_malicious,
            "threat_type": threat_type,
            "target_brand": target_brand,
            "url_penalty": penalty,
            "is_partial_result": is_partial,
            "note": note,
        }
