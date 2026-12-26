package vn.edu.hcmus.smartguard.domain

import retrofit2.HttpException

object SosOutcome {
    const val OFFLINE = "Người bảo hộ đang ngoại tuyến. SOS sẽ tới khi máy họ có mạng lại."
    const val NOBODY = "Chưa có người bảo hộ nào nhận SOS. Hãy liên kết ở tab Gia đình."
    const val FAILED = "Không gửi được SOS tới người bảo hộ. Hãy gọi trực tiếp cho người thân."
    const val COOLDOWN = "Yêu cầu SOS vừa được xử lý. Đợi 10 giây rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân."
    const val NETWORK = "Không gửi được SOS. Kiểm tra mạng rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân."

    fun fromResponse(body: Map<String, Any?>): String {
        if (body["success"] == false) return FAILED
        val deliveries = body["deliveries"] as? List<*> ?: return FAILED
        if (deliveries.isEmpty()) return NOBODY
        val byStatus = deliveries.map { it as? Map<*, *> }
            .groupBy({ (it?.get("delivery_status") as? String)?.trim()?.uppercase() }, { (it?.get("guardian_phone") as? String)?.let(PhoneValidator::normalize) })
        val sent = byStatus["SENT"]?.distinct()?.size ?: 0
        return when {
            sent > 0 -> "Đã gửi SOS tới $sent người bảo hộ."
            "PENDING" in byStatus -> OFFLINE
            else -> FAILED
        }
    }

    fun fromError(error: Throwable): String =
        if (error is HttpException && error.code() == 429) COOLDOWN else NETWORK
}
