package vn.edu.hcmus.smartguard.domain

import retrofit2.HttpException

object GuardianOutcome {
    const val INVALID_PHONE = "SĐT không hợp lệ. Nhập số di động Việt Nam gồm 10 chữ số."
    const val SELF = "Không thể tự nhờ chính mình bảo hộ. Hãy nhập SĐT của người thân."
    const val DUPLICATE = "Bạn đã mời người này rồi. Nhờ họ mở app và bấm Xác nhận lời mời bảo hộ."
    const val NOT_FOUND = "Chưa có lời mời bảo hộ từ số này. Nhờ người đó gửi lời mời trước."
    const val NETWORK = "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."
    const val REJECTED = "Máy chủ chưa xử lý được yêu cầu. Thử lại sau ít phút."

    private val CODE = Regex("\"code\"\\s*:\\s*\"([A-Z_]+)\"")

    fun fromError(error: Throwable): String {
        if (error !is HttpException) return NETWORK
        val body = runCatching { error.response()?.errorBody()?.string() }.getOrNull().orEmpty()
        return when (CODE.find(body)?.groupValues?.get(1)) {
            "SELF_GUARDIAN_NOT_ALLOWED" -> SELF
            "DUPLICATE_GUARDIAN_LINK" -> DUPLICATE
            "GUARDIAN_LINK_NOT_FOUND" -> NOT_FOUND
            "INVALID_PHONE_NUMBER" -> INVALID_PHONE
            else -> REJECTED
        }
    }
}
