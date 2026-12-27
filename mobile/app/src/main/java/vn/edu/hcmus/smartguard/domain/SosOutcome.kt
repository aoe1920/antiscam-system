package vn.edu.hcmus.smartguard.domain

import com.google.gson.JsonParser
import retrofit2.HttpException

object SosOutcome {
    const val OFFLINE = "Người bảo hộ đang ngoại tuyến. SOS sẽ tới khi máy họ có mạng lại."
    const val NOBODY = "Chưa có người bảo hộ nào nhận SOS. Hãy liên kết ở tab Gia đình."
    const val FAILED = "Không gửi được SOS tới người bảo hộ. Hãy gọi trực tiếp cho người thân."
    const val COOLDOWN = "Yêu cầu SOS vừa được xử lý. Đợi 10 giây rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân."
    const val RATE_LIMIT = "Bạn đang gửi quá nhanh. Đợi một lát rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân."
    const val NETWORK = "Không gửi được SOS. Kiểm tra mạng rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân."
    private const val CHANNEL_FCM = "FCM"
    private const val CHANNEL_WEB_PUSH = "WEB_PUSH"

    fun fromResponse(body: Map<String, Any?>): String {
        if (body["success"] == false) return FAILED
        val deliveries = body["deliveries"] as? List<*> ?: return FAILED
        if (deliveries.isEmpty()) return NOBODY
        val fcmSent = mutableSetOf<String?>()
        var fcmPending = false
        val webSent = mutableSetOf<String?>()
        for (raw in deliveries) {
            val item = raw as? Map<*, *> ?: continue
            val status = (item["delivery_status"] as? String)?.trim()?.uppercase() ?: continue
            val channel = resolveChannel(item) ?: continue
            val phone = (item["guardian_phone"] as? String)?.let(PhoneValidator::normalize)
            when (channel) {
                CHANNEL_FCM -> when (status) {
                    "SENT" -> fcmSent += phone
                    "PENDING" -> fcmPending = true
                }
                CHANNEL_WEB_PUSH -> if (status == "SENT") {
                    webSent += phone
                }
            }
        }
        return when {
            fcmSent.isNotEmpty() -> "Đã gửi SOS tới ${fcmSent.size} người bảo hộ."
            fcmPending -> OFFLINE
            webSent.isNotEmpty() ->
                "Mới báo được trên trình duyệt của ${webSent.size} người bảo hộ, điện thoại của họ chưa nhận. Hãy gọi trực tiếp cho người thân."
            else -> FAILED
        }
    }

    fun fromError(error: Throwable): String {
        if (error is HttpException && error.code() == 429) {
            val raw = runCatching { error.response()?.errorBody()?.string() }.getOrNull()
            return if (extractErrorCode(raw) == "RATE_LIMIT_EXCEEDED") RATE_LIMIT else COOLDOWN
        }
        return NETWORK
    }

    private fun resolveChannel(item: Map<*, *>): String? {
        if (!item.containsKey("channel")) return CHANNEL_FCM
        val raw = item["channel"] as? String ?: return null
        val normalized = raw.trim().uppercase()
        return when (normalized) {
            CHANNEL_FCM -> CHANNEL_FCM
            CHANNEL_WEB_PUSH -> CHANNEL_WEB_PUSH
            else -> null
        }
    }

    private fun extractErrorCode(rawBody: String?): String? {
        if (rawBody.isNullOrBlank()) return null
        return runCatching {
            val root = JsonParser.parseString(rawBody).asJsonObject
            val detail = root.get("detail")
            when {
                detail != null && detail.isJsonObject -> detail.asJsonObject.get("code")?.asString
                root.has("code") -> root.get("code")?.asString
                else -> null
            }
        }.getOrNull()?.trim()?.uppercase()
    }
}
