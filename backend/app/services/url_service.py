import json
import os
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional


class GoogleSafeBrowsingAdapter:
    """
    Adapter kết nối Google Safe Browsing API v4 (PA03 Bảng 9 & Bảng 12, FR-2.7, TC-15, TC-16).
    Tự động xử lý lỗi/timeout để hệ thống tiếp tục đối chiếu kho tên miền độc hại cục bộ.
    """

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
    """Bộ chuẩn hóa đường dẫn và kiểm tra tên miền giả mạo / độc hại (FR-2.7, TC-15, TC-16)."""

    LOCAL_MALICIOUS_DOMAINS: Dict[str, Dict[str, str]] = {
        "vietcombank-verify-login.com": {"threat_type": "FAKE_BANK", "target_brand": "Vietcombank"},
        "bidv-ibanking-check.vn": {"threat_type": "FAKE_BANK", "target_brand": "BIDV"},
        "dichvucong-capnhat-cccd.net": {"threat_type": "PHISHING", "target_brand": "Cổng Dịch vụ công"},
        "shopee-nhiemvu-ctv.top": {"threat_type": "SCAM_ECOMMERCE", "target_brand": "Shopee"},
        "mbbank-xacthuc247.xyz": {"threat_type": "FAKE_BANK", "target_brand": "MBBank"},
    }

    SUSPICIOUS_TLDS = (".xyz", ".top", ".click", ".buzz", ".loan", ".work")
    PROTECTED_BRANDS = ("vietcombank", "vietinbank", "mbbank", "techcombank", "bidv", "dichvucong", "vneid")
    OFFICIAL_DOMAINS = (
        "vietcombank.com.vn",
        "vietinbank.vn",
        "mbbank.com.vn",
        "techcombank.com",
        "bidv.com.vn",
        "dichvucong.gov.vn",
        "vneid.gov.vn",
    )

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

        is_malicious = False
        threat_type: Optional[str] = None
        target_brand: Optional[str] = None
        penalty = 0.0

        # 1. Tra danh sách đen cục bộ (bảng malicious_domains)
        if domain in cls.LOCAL_MALICIOUS_DOMAINS:
            hit = cls.LOCAL_MALICIOUS_DOMAINS[domain]
            is_malicious = True
            threat_type = hit["threat_type"]
            target_brand = hit["target_brand"]
            penalty = 100.0
        else:
            # Phát hiện giả mạo thương hiệu ngân hàng / cổng dịch vụ công
            for brand in cls.PROTECTED_BRANDS:
                if brand in domain and not any(domain == off or domain.endswith("." + off) for off in cls.OFFICIAL_DOMAINS):
                    is_malicious = True
                    threat_type = "FAKE_BANK" if brand not in ("dichvucong", "vneid") else "PHISHING"
                    target_brand = brand.upper()
                    penalty = 95.0
                    break
            if not is_malicious and domain.endswith(cls.SUSPICIOUS_TLDS):
                threat_type = "SUSPICIOUS_TLD"
                penalty = 45.0

        # 2. Tra Google Safe Browsing qua Adapter (có fallback theo NFR-6 / TC-16)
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
