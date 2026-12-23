package vn.edu.hcmus.smartguard.data.remote

import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.domain.AccountNumber
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.util.runSuspendCatching

object EntityVerifier {
    const val TYPE_PHONE = "phone_number"
    const val TYPE_BANK = "bank_account"
    const val TYPE_DOMAIN = "domain"
    const val TYPE_TEXT = "content_text"
    private val SCHEME = Regex("^https?://", RegexOption.IGNORE_CASE)

    suspend fun verify(
        entityType: String,
        rawValue: String,
        userId: String? = null,
        api: SmartGuardApiService = SmartGuardNetwork.api
    ): VerificationDto {
        val value = when (entityType) {
            TYPE_PHONE -> PhoneValidator.normalize(rawValue)
            TYPE_BANK -> AccountNumber.parse(rawValue) ?: rawValue.trim()
            TYPE_DOMAIN -> rawValue.trim().replace(SCHEME) { it.value.lowercase() }
            else -> rawValue.trim()
        }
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
            result.threat_type.orEmpty().trim(),
            result.target_brand?.trim()?.takeIf { it.isNotEmpty() }?.let { "giả mạo $it" },
            result.note.orEmpty().trim()
        ).filter { it.isNotEmpty() }.joinToString(" — ").ifEmpty { "Kiểm tra đường dẫn hoàn tất" }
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
