package vn.edu.hcmus.smartguard.alert

object SosMessage {
    fun forGuardian(userId: String?): String {
        val person = if (userId.isNullOrBlank()) "Người thân" else "Người thân ($userId)"
        return "$person đang tiếp xúc với số, tài khoản hoặc đường dẫn lừa đảo mức Nguy hiểm!"
    }
}
