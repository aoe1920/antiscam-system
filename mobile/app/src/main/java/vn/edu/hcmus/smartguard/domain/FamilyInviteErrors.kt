package vn.edu.hcmus.smartguard.domain

import com.google.gson.JsonParser
import retrofit2.HttpException

object FamilyInviteErrors {
    fun messageFor(error: Throwable, fallback: String = "Không gửi được lời mời từ mã QR."): String {
        val http = error as? HttpException ?: return fallback
        val code = runCatching {
            val raw = http.response()?.errorBody()?.string().orEmpty()
            val detail = JsonParser.parseString(raw).asJsonObject.getAsJsonObject("detail")
            detail?.get("code")?.asString
        }.getOrNull()
        return messageForCode(code) ?: fallback
    }

    fun messageForCode(code: String?): String? = when (code) {
        "INVITE_CODE_INVALID" -> "Mã này không phải mã mời gia đình SmartGuard."
        "INVITE_CODE_EXPIRED" -> "Mã mời đã hết hạn sau 10 phút. Nhờ người thân tạo mã mới."
        "INVITE_CODE_USED" -> "Mã mời này đã được dùng rồi. Nhờ người thân tạo mã mới."
        "CANNOT_INVITE_SELF" -> "Đây là mã QR của chính bạn."
        "ALREADY_MEMBER" -> "Người này đã ở trong gia đình của bạn."
        "ALREADY_INVITED" -> "Đã gửi lời mời cho người này rồi, đang chờ đồng ý."
        "IN_OTHER_FAMILY" -> "Người này đang ở trong một gia đình khác."
        "FAMILY_FULL" -> "Gia đình đã đủ tối đa 20 thành viên."
        "FAMILY_OWNER_ONLY" -> "Chỉ chủ gia đình mới mời thêm người được."
        "TOO_MANY_INVITES" -> "Bạn đã gửi quá nhiều lời mời trong 1 giờ. Thử lại sau."
        "FAMILY_FEATURE_NOT_READY" -> "Chức năng mã mời gia đình đang cập nhật trên máy chủ."
        "HISTORY_NOT_SHARED" -> "Người thân chưa cho phép bạn xem lịch sử cảnh báo."
        else -> null
    }
}
