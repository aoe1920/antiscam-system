package vn.edu.hcmus.smartguard.alert

object SosMessage {
    fun forGuardian(userId: String?): String = forGuardian(userId, null)

    fun forGuardian(userId: String?, senderName: String?): String {
        val person = when {
            !senderName.isNullOrBlank() -> senderName
            !userId.isNullOrBlank() -> "Người thân ($userId)"
            else -> "Người thân"
        }
        return "$person đang tiếp xúc với số, tài khoản hoặc đường dẫn lừa đảo mức Nguy hiểm!"
    }
}
