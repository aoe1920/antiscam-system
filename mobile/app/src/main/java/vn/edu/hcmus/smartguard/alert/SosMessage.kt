package vn.edu.hcmus.smartguard.alert

object SosMessage {
    fun forGuardian(userId: String?): String = forGuardian(userId, null)

    fun forGuardian(userId: String?, senderName: String?): String =
        "${person(userId, senderName)} đang tiếp xúc với số, tài khoản hoặc đường dẫn lừa đảo mức Nguy hiểm!"

    fun pressedByHand(userId: String?, senderName: String?): String =
        "${person(userId, senderName)} vừa bấm SOS. Hãy gọi lại ngay."

    private fun person(userId: String?, senderName: String?): String = when {
        !senderName.isNullOrBlank() -> senderName
        !userId.isNullOrBlank() -> "Người thân ($userId)"
        else -> "Người thân"
    }
}
