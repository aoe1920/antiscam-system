package vn.edu.hcmus.smartguard.alert

object SosMessage {
    fun forGuardian(userId: String?): String =
        if (userId.isNullOrBlank()) {
            "Người thân đang tiếp xúc thực thể lừa đảo mức CRITICAL!"
        } else {
            "Người thân ($userId) đang tiếp xúc thực thể lừa đảo mức CRITICAL!"
        }
}
