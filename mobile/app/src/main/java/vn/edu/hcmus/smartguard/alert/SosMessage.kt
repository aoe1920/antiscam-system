package vn.edu.hcmus.smartguard.alert

/** Lời cảnh báo hiện cho người bảo hộ khi nhận SOS (tin FCM hoặc chạm vào thông báo). */
object SosMessage {
    fun forGuardian(userId: String?): String =
        if (userId.isNullOrBlank()) {
            "Người thân đang tiếp xúc thực thể lừa đảo mức CRITICAL!"
        } else {
            "Người thân ($userId) đang tiếp xúc thực thể lừa đảo mức CRITICAL!"
        }
}
