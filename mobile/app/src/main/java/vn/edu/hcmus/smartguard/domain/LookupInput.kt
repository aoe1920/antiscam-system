package vn.edu.hcmus.smartguard.domain

enum class LookupMode(val label: String, val hint: String, val example: String) {
    TEXT(
        "Nội dung",
        "Dán tin nhắn, bài đăng thuê trọ, tuyển dụng hoặc đường dẫn",
        "Ví dụ: Cho thuê phòng Q10 giá rẻ, chuyển cọc giữ phòng ngay vào STK…"
    ),
    PHONE("SĐT", "Số điện thoại cần kiểm tra", "Ví dụ: 0987 654 321"),
    BANK("STK", "Số tài khoản ngân hàng người kia đưa cho bạn", "Ví dụ: 1029 3847 56"),
    QR("QR", "Quét mã, hoặc dán chuỗi trong mã QR", "Ví dụ: 00020101021238…")
}

sealed interface LookupRequest {
    data class Entity(val type: String, val value: String) : LookupRequest
    data class VietQr(val payload: String) : LookupRequest
    data class Invalid(val message: String) : LookupRequest
}

object LookupInput {
    private const val MAX_TEXT_LENGTH = 5_000
    private val ACCOUNT_SEPARATORS = Regex("[\\s\\h.-]")
    private val ACCOUNT = Regex("^\\d{6,19}$")

    fun resolve(mode: LookupMode, raw: String): LookupRequest {
        val value = raw.trim()
        if (value.isEmpty()) return LookupRequest.Invalid(emptyMessage(mode))
        return when (mode) {
            LookupMode.TEXT, LookupMode.QR -> detect(value)
            LookupMode.PHONE -> if (PhoneValidator.isLookupNumber(value)) {
                LookupRequest.Entity("phone_number", PhoneValidator.normalize(value))
            } else {
                LookupRequest.Invalid("Số điện thoại phải có 10 hoặc 11 chữ số (bắt đầu bằng 0, +84 hoặc tổng đài 1800/1900).")
            }
            LookupMode.BANK -> {
                val account = value.replace(ACCOUNT_SEPARATORS, "")
                if (ACCOUNT.matches(account)) {
                    LookupRequest.Entity("bank_account", account)
                } else {
                    LookupRequest.Invalid("Số tài khoản chỉ gồm chữ số, dài từ 6 đến 19 số.")
                }
            }
        }
    }

    private fun detect(value: String): LookupRequest = when {
        VietQrDetector.looksLikeVietQr(value) -> LookupRequest.VietQr(value)
        value.length > MAX_TEXT_LENGTH -> LookupRequest.Invalid("Nội dung dài quá 5.000 ký tự.")
        else -> LookupRequest.Entity(EntityTypeGuesser.guess(value), value)
    }

    private fun emptyMessage(mode: LookupMode): String = when (mode) {
        LookupMode.TEXT -> "Hãy dán nội dung cần kiểm tra."
        LookupMode.PHONE -> "Hãy nhập số điện thoại."
        LookupMode.BANK -> "Hãy nhập số tài khoản."
        LookupMode.QR -> "Hãy quét mã hoặc dán chuỗi trong mã QR."
    }
}
