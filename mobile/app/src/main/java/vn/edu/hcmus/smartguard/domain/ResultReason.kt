package vn.edu.hcmus.smartguard.domain

import vn.edu.hcmus.smartguard.data.remote.VerificationDto

object ResultReason {
    const val TACTICS = "Có các dấu hiệu thường gặp ở tin lừa đảo:"
    const val UNVERIFIED = "Chưa nhận được kết quả từ máy chủ. Kiểm tra mạng rồi thử lại sau ít phút."
    private const val STAY_ALERT = "Vẫn nên tự xác minh trước khi chuyển tiền hoặc gửi mã OTP."

    fun of(verdict: VerificationDto, tone: RiskTone): String = when (tone) {
        RiskTone.SAFE -> official(verdict)
        RiskTone.UNKNOWN -> if (RiskPolicy.isUnverified(verdict.risk_level)) UNVERIFIED else noRecord(verdict.entity_type)
        else -> AlertReason.of(verdict)
    }

    fun noRecord(entityType: String): String = when (entityType) {
        "phone_number" -> "Chưa có báo cáo nào về số này. $STAY_ALERT"
        "bank_account" -> "Chưa có báo cáo nào về tài khoản này. $STAY_ALERT"
        "domain" -> "Chưa có báo cáo nào về đường dẫn này. $STAY_ALERT"
        else -> "Chưa thấy dấu hiệu lừa đảo rõ ràng trong nội dung này. $STAY_ALERT"
    }

    private fun official(verdict: VerificationDto): String {
        val message = PlainLanguage.clean(verdict.message)
        return if (message.isNotEmpty() && !AlertReason.isGeneric(message)) message else "Thuộc danh sách chính thức đã xác minh."
    }
}
