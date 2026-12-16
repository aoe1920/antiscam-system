package vn.edu.hcmus.smartguard.data.remote

import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.util.runSuspendCatching

/**
 * Gọi đúng endpoint cho từng loại thực thể và luôn trả về một VerificationDto:
 * - phone_number: chuẩn hóa về 0xxxxxxxxx trước khi gửi, mất mạng thì tra danh sách đen cục bộ.
 * - content_text: gửi kèm content_text để backend chạy verify_post (NLP/đòn tâm lý).
 * - domain: gọi POST /verify/url (UrlService.inspect_url) vì /verify/entity không hỗ trợ domain.
 */
object EntityVerifier {
    const val TYPE_PHONE = "phone_number"
    const val TYPE_BANK = "bank_account"
    const val TYPE_DOMAIN = "domain"
    const val TYPE_TEXT = "content_text"

    suspend fun verify(
        entityType: String,
        rawValue: String,
        userId: String? = null,
        api: SmartGuardApiService = SmartGuardNetwork.api
    ): VerificationDto {
        val value = if (entityType == TYPE_PHONE) PhoneValidator.normalize(rawValue) else rawValue.trim()
        val remote = runSuspendCatching {
            when (entityType) {
                TYPE_DOMAIN -> api.verifyUrl(UrlInspectPayload(url = value)).data?.let { fromUrlResult(value, it) }
                TYPE_TEXT -> api.verifyEntity(
                    VerifyEntityPayload(entity_type = TYPE_TEXT, value = value, user_id = userId, content_text = value)
                ).data
                else -> api.verifyEntity(
                    VerifyEntityPayload(entity_type = entityType, value = value, user_id = userId)
                ).data
            }
        }.getOrNull()
        return remote ?: offline(entityType, value)
    }

    fun offline(entityType: String, value: String): VerificationDto =
        if (entityType == TYPE_PHONE) {
            LocalOfflineBlacklist.checkOffline(value)
        } else {
            VerificationDto(
                entity_type = entityType,
                entity_value = value,
                credit_score = 50.0,
                risk_level = RiskPolicy.LEVEL_UNVERIFIED,
                trigger_sos = false,
                graph_depth = 0,
                message = "Chưa xác thực được do mất kết nối hoặc dữ liệu không hợp lệ"
            )
        }

    fun fromUrlResult(value: String, result: UrlInspectDto): VerificationDto {
        val penalty = (result.url_penalty ?: 0.0).coerceIn(0.0, 100.0)
        val score = 100.0 - penalty
        val level = if (result.is_malicious == true) "CRITICAL" else RiskPolicy.levelForScore(score)
        val reason = listOfNotNull(
            result.threat_type,
            result.target_brand?.let { "giả mạo $it" },
            result.note
        ).joinToString(" — ").ifEmpty { "Kiểm tra đường dẫn hoàn tất" }
        return VerificationDto(
            entity_type = TYPE_DOMAIN,
            entity_value = result.normalized_url ?: value,
            credit_score = score,
            risk_level = level,
            trigger_sos = level == "CRITICAL",
            graph_depth = 0,
            message = reason
        )
    }
}
