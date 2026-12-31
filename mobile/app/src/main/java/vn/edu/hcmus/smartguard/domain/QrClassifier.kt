package vn.edu.hcmus.smartguard.domain

enum class QrKind {
    VIETQR,
    GROUP_INVITE,
    LINK,
    UNSUPPORTED,
    TEXT
}

data class ClassifiedQr(
    val kind: QrKind,
    val rawPayload: String,
    val normalizedUrl: String? = null,
    val groupPlatform: String? = null,
    val groupWarning: String? = null,
    val explanation: String? = null
)

object QrClassifier {
    const val MAX_LENGTH = 2_000
    private val UNSUPPORTED_PREFIXES = listOf(
        "WIFI:", "BEGIN:VCARD", "BEGIN:VEVENT", "SMSTO:", "SMS:", "MATMSG:", "MAILTO:", "TEL:", "GEO:"
    )
    private val SCHEME = Regex("^https?://", RegexOption.IGNORE_CASE)
    private val BARE_DOMAIN = Regex("^[a-z0-9-]+(\\.[a-z0-9-]+)+([/?#].*)?$", RegexOption.IGNORE_CASE)
    private val VIETQR_URL = Regex("^https?://(?:img\\.)?vietqr\\.io/image/\\d{6}-[A-Za-z0-9]+", RegexOption.IGNORE_CASE)
    private val ZALO_GROUP = Regex("^(?:https?://)?(?:www\\.)?zalo\\.me/g/\\S+", RegexOption.IGNORE_CASE)
    private val TELEGRAM_GROUP = Regex("^(?:https?://)?(?:www\\.)?(?:t\\.me|telegram\\.me)/(?:\\+|joinchat/)\\S+", RegexOption.IGNORE_CASE)
    private val MESSENGER_GROUP = Regex("^(?:https?://)?(?:www\\.)?m\\.me/j/\\S+", RegexOption.IGNORE_CASE)

    fun classify(raw: String): ClassifiedQr {
        val value = raw.trim()
        if (value.isEmpty()) {
            return ClassifiedQr(
                kind = QrKind.UNSUPPORTED,
                rawPayload = value,
                explanation = "Mã QR trống, không có nội dung để kiểm tra."
            )
        }
        if (value.length > MAX_LENGTH) {
            return ClassifiedQr(
                kind = QrKind.UNSUPPORTED,
                rawPayload = value.take(MAX_LENGTH),
                explanation = "Nội dung mã QR quá dài (hơn 2.000 ký tự). Ứng dụng không tự mở để bảo vệ thiết bị."
            )
        }
        val upper = value.uppercase()
        val unsupported = UNSUPPORTED_PREFIXES.firstOrNull { upper.startsWith(it) }
        if (unsupported != null) {
            val label = when {
                unsupported.startsWith("WIFI") -> "cài đặt Wi-Fi"
                unsupported.startsWith("BEGIN:VCARD") -> "danh thiếp liên hệ"
                unsupported.startsWith("BEGIN:VEVENT") -> "lịch sự kiện"
                unsupported.startsWith("SMS") -> "soạn tin nhắn SMS"
                unsupported.startsWith("MAILTO") || unsupported.startsWith("MATMSG") -> "soạn email"
                unsupported.startsWith("TEL") -> "quay số điện thoại"
                else -> "toạ độ bản đồ"
            }
            return ClassifiedQr(
                kind = QrKind.UNSUPPORTED,
                rawPayload = value,
                explanation = "Đây là mã QR $label, không phải VietQR hay liên kết web nên không tự thực thi."
            )
        }
        if (VietQrDetector.looksLikeVietQr(value) || VIETQR_URL.containsMatchIn(value)) {
            return ClassifiedQr(kind = QrKind.VIETQR, rawPayload = value)
        }
        val groupPlatform = when {
            ZALO_GROUP.matches(value) -> "Zalo"
            TELEGRAM_GROUP.matches(value) -> "Telegram"
            MESSENGER_GROUP.matches(value) -> "Messenger"
            else -> null
        }
        if (groupPlatform != null) {
            val url = if (SCHEME.containsMatchIn(value)) value else "https://$value"
            return ClassifiedQr(
                kind = QrKind.GROUP_INVITE,
                rawPayload = value,
                normalizedUrl = url,
                groupPlatform = groupPlatform.lowercase(),
                groupWarning = "Cẩn trọng lời mời vào nhóm $groupPlatform lạ. Nhóm lạ thường được dùng để lừa đầu tư, làm nhiệm vụ nạp tiền hoặc giả mạo tư vấn. Không tự động mở và không chuyển tiền."
            )
        }
        val noSpace = value.none { it.isWhitespace() }
        if (noSpace && (SCHEME.containsMatchIn(value) || BARE_DOMAIN.matches(value))) {
            val tld = value.replace(SCHEME, "").substringBefore('/').substringBefore('?').substringBefore('#').substringAfterLast('.')
            if (tld.length >= 2 && tld.all { it.isLetter() }) {
                val url = if (SCHEME.containsMatchIn(value)) value else "https://$value"
                return ClassifiedQr(kind = QrKind.LINK, rawPayload = value, normalizedUrl = url)
            }
        }
        return ClassifiedQr(kind = QrKind.TEXT, rawPayload = value)
    }
}
