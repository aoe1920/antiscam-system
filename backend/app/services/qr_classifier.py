import re
from typing import Any, Dict, Optional
from urllib.parse import urlsplit

from backend.app.services.vision_service import VisionService

MAX_QR_LENGTH = 2000

_UNSUPPORTED_PREFIXES = (
    ("WIFI:", "mã cấu hình Wi-Fi"),
    ("BEGIN:VCARD", "danh thiếp điện tử (vCard)"),
    ("BEGIN:VEVENT", "sự kiện lịch (iCalendar)"),
    ("SMSTO:", "lệnh soạn tin nhắn SMS"),
    ("SMS:", "lệnh soạn tin nhắn SMS"),
    ("MATMSG:", "lệnh soạn email"),
    ("MAILTO:", "địa chỉ email"),
    ("TEL:", "số quay nhanh điện thoại"),
    ("GEO:", "tọa độ bản đồ"),
)

_BARE_DOMAIN_RE = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$", re.IGNORECASE)

_GROUP_WARNINGS = {
    "zalo": (
        "Cảnh báo lời mời vào nhóm Zalo lạ: không tham gia nhóm không rõ nguồn gốc, "
        "không làm nhiệm vụ nhận thưởng và tuyệt đối không chuyển tiền theo hướng dẫn trong nhóm."
    ),
    "telegram": (
        "Cảnh báo lời mời vào nhóm Telegram lạ: nhiều vụ lừa đảo nạp tiền, giả mạo sàn đầu tư "
        "diễn ra trong nhóm kín. Không tham gia hoặc chuyển tiền cho người lạ."
    ),
    "messenger": (
        "Cảnh báo lời mời vào nhóm Messenger lạ: hãy xác minh trực tiếp với người gửi trước khi "
        "tham gia và không chuyển tiền hay cung cấp mã OTP trong nhóm."
    ),
}


def _match_group_invite(candidate_url: str) -> Optional[str]:
    try:
        parts = urlsplit(candidate_url)
    except ValueError:
        return None
    if parts.username or parts.password:
        return None
    host = (parts.hostname or "").lower().rstrip(".")
    if host.startswith("www."):
        host = host[4:]
    path = (parts.path or "").lower()
    if host == "zalo.me" and path.startswith("/g/"):
        return "zalo"
    if host in ("t.me", "telegram.me") and (path.startswith("/+") or path.startswith("/joinchat/")):
        return "telegram"
    if host == "m.me" and path.startswith("/j/"):
        return "messenger"
    return None


def _is_link_candidate(stripped: str) -> Optional[str]:
    if not stripped or re.search(r"\s", stripped):
        return None
    lowered = stripped.lower()
    if lowered.startswith(("http://", "https://")):
        try:
            parts = urlsplit(stripped)
        except ValueError:
            return None
        host = (parts.hostname or "").lower().rstrip(".")
        if host and "." in host:
            return stripped
        return None
    if _BARE_DOMAIN_RE.fullmatch(stripped):
        with_scheme = "https://" + stripped
        try:
            parts = urlsplit(with_scheme)
        except ValueError:
            return None
        host = (parts.hostname or "").lower().rstrip(".")
        tld = host.rsplit(".", 1)[-1] if "." in host else ""
        if host and re.fullmatch(r"[a-z]{2,}", tld):
            return with_scheme
    return None


def classify_qr_payload(payload: str) -> Dict[str, Any]:
    raw = (payload or "").strip()

    if raw and VisionService.parse_vietqr_tlv(raw).is_valid:
        return {
            "qr_kind": "vietqr",
            "group_invite_platform": None,
            "group_invite_warning": None,
            "kind_message": "Mã thanh toán VietQR hợp lệ. Hệ thống sẽ kiểm tra số tài khoản thụ hưởng.",
            "raw_payload": raw,
        }

    if len(raw) > MAX_QR_LENGTH:
        return {
            "qr_kind": "unsupported",
            "group_invite_platform": None,
            "group_invite_warning": None,
            "kind_message": (
                f"Nội dung mã QR quá dài (vượt giới hạn {MAX_QR_LENGTH} ký tự) nên không được phân tích "
                "như liên kết hay tài khoản ngân hàng."
            ),
            "raw_payload": raw,
        }

    upper = raw.upper()
    for prefix, label in _UNSUPPORTED_PREFIXES:
        if upper.startswith(prefix):
            return {
                "qr_kind": "unsupported",
                "group_invite_platform": None,
                "group_invite_warning": None,
                "kind_message": (
                    f"Đây là {label}, không phải mã thanh toán VietQR hay đường dẫn web nên hệ thống "
                    "không kiểm tra như tài khoản hoặc liên kết lừa đảo."
                ),
                "raw_payload": raw,
            }

    url_candidate = _is_link_candidate(raw)
    if url_candidate is not None:
        platform = _match_group_invite(url_candidate)
        if platform is not None:
            warning = _GROUP_WARNINGS[platform]
            return {
                "qr_kind": "group_invite",
                "group_invite_platform": platform,
                "group_invite_warning": warning,
                "kind_message": f"Phát hiện đường dẫn mời tham gia nhóm {platform.capitalize()}.",
                "raw_payload": raw,
            }
        return {
            "qr_kind": "link",
            "group_invite_platform": None,
            "group_invite_warning": None,
            "kind_message": "Mã QR chứa đường dẫn web. Hệ thống chỉ kiểm tra an toàn và không tự động mở trang.",
            "raw_payload": raw,
        }

    return {
        "qr_kind": "text",
        "group_invite_platform": None,
        "group_invite_warning": None,
        "kind_message": "Mã QR chứa văn bản thường. Hệ thống sẽ phân tích nội dung để tìm dấu hiệu lừa đảo.",
        "raw_payload": raw,
    }
