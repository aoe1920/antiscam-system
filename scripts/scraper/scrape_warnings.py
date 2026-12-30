import argparse
import html
import json
import re
import time
import urllib.request
from pathlib import Path
from typing import Dict, List

from scrapling.parser import Selector

RSS_FEEDS = (
    ("vnexpress_so_hoa", "https://vnexpress.net/rss/so-hoa.rss"),
    ("vnexpress_phap_luat", "https://vnexpress.net/rss/phap-luat.rss"),
)

SCAM_KEYWORDS = (
    "lừa đảo",
    "chiếm đoạt",
    "giả mạo",
    "mạo danh",
    "phishing",
    "cảnh báo",
    "đường dây",
    "mã otp",
    "sinh trắc học",
    "deepfake",
    "tài khoản ngân hàng",
)

WHITELIST_PHONES = {"113", "114", "115", "156", "5656", "1900156"}
WHITELIST_DOMAIN_SUFFIXES = (
    ".gov.vn",
    "vnexpress.net",
    "tuoitre.vn",
    "vietnamnet.vn",
    "vietcombank.com.vn",
    "bidv.com.vn",
    "vietinbank.vn",
    "techcombank.com",
    "agribank.com.vn",
    "mbbank.com.vn",
    "vpbank.com.vn",
    "acb.com.vn",
    "tpb.vn",
    "sacombank.com.vn",
    "chongluadao.vn",
    "khonggianmang.vn",
    "tinnhiemmang.vn",
)

PHONE_RE = re.compile(r"(?<![\w+])(?:\+84|0)(?:[\s.\-]?\d){9,10}(?!\d)")
URL_RE = re.compile(r"https?://[^\s<>\"')”’]+", re.IGNORECASE)


def fetch_bytes(url: str, timeout: int = 15) -> bytes:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "SmartGuardResearchScraper/1.0 (+https://antiscam-system.vercel.app)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def is_whitelisted_phone(phone: str) -> bool:
    if phone in WHITELIST_PHONES:
        return True
    if phone.startswith(("1800", "1900")):
        return True
    return False


def is_whitelisted_url(url: str) -> bool:
    low = url.lower()
    m = re.match(r"https?://([^/:?#]+)", low)
    host = m.group(1) if m else ""
    return any(host == s or host.endswith(s) for s in WHITELIST_DOMAIN_SUFFIXES)


def extract_entities(text: str) -> Dict[str, List[str]]:
    phones = []
    seen_p = set()
    for m in PHONE_RE.finditer(text):
        digits = re.sub(r"\D", "", m.group(0))
        norm = ("0" + digits[2:]) if m.group(0).startswith("+84") else digits
        if not re.fullmatch(r"0(?:(?:3|5|7|8|9)\d{8}|2\d{8,9})", norm):
            continue
        if is_whitelisted_phone(norm) or norm in seen_p:
            continue
        seen_p.add(norm)
        phones.append(norm)

    urls = []
    seen_u = set()
    for m in URL_RE.finditer(text):
        cleaned = m.group(0).rstrip(".,;:!?)]}”’\"")
        if not cleaned or is_whitelisted_url(cleaned) or cleaned in seen_u:
            continue
        seen_u.add(cleaned)
        urls.append(cleaned)

    return {"phone_numbers": phones, "urls": urls}


def parse_rss_items(source_name: str, xml_bytes: bytes) -> List[Dict]:
    sel = Selector(xml_bytes)
    results = []
    for item in sel.css("item"):
        title = html.unescape(" ".join(item.css("title::text").getall()).strip())
        link = " ".join(item.css("link::text").getall()).strip()
        pub_date = " ".join(item.css("pubDate::text").getall()).strip()
        raw_desc = " ".join(item.css("description::text").getall()).strip()
        desc_text = html.unescape(re.sub(r"<[^>]+>", " ", raw_desc))
        desc_text = " ".join(desc_text.split())
        combined = f"{title} {desc_text}".lower()
        if not any(kw in combined for kw in SCAM_KEYWORDS):
            continue
        entities = extract_entities(f"{title} {desc_text}")
        results.append(
            {
                "source": source_name,
                "title": title,
                "summary": desc_text[:400],
                "source_url": link,
                "published_at": pub_date,
                "status": "PENDING_REVIEW",
                "extracted_entities": entities,
            }
        )
    return results


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="", help="Optional output JSON path")
    ap.add_argument("--delay", type=float, default=1.5, help="Delay seconds between feeds")
    args = ap.parse_args()

    all_items: List[Dict] = []
    for idx, (name, url) in enumerate(RSS_FEEDS):
        if idx > 0:
            time.sleep(max(0.0, args.delay))
        xml_bytes = fetch_bytes(url)
        all_items.extend(parse_rss_items(name, xml_bytes))

    payload = {"count": len(all_items), "items": all_items}
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
