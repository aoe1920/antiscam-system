package vn.edu.hcmus.smartguard.data.remote

import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.domain.AccountNumber
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.PlainLanguage
import vn.edu.hcmus.smartguard.domain.ProtectionMode
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.util.runSuspendCatching

object EntityVerifier {
    const val TYPE_PHONE = "phone_number"
    const val TYPE_BANK = "bank_account"
    const val TYPE_DOMAIN = "domain"
    const val TYPE_TEXT = "content_text"
    private const val MAX_CRITICAL_SCORE = 24.9
    private val SCHEME = Regex("^https?://", RegexOption.IGNORE_CASE)

    suspend fun verify(
        entityType: String,
        rawValue: String,
        userId: String? = null,
        api: SmartGuardApiService = SmartGuardNetwork.api,
        protection: ProtectionMode = ProtectionMode.STRICT
    ): VerificationDto {
        val value = when (entityType) {
            TYPE_PHONE -> PhoneValidator.normalize(rawValue)
            TYPE_BANK -> AccountNumber.parse(rawValue) ?: rawValue.trim()
            TYPE_DOMAIN -> rawValue.trim().replace(SCHEME) { it.value.lowercase() }
            else -> rawValue.trim()
        }
        val remote = runSuspendCatching {
            when (entityType) {
                TYPE_DOMAIN -> api.verifyUrl(UrlInspectPayload(url = value, user_id = userId)).data
                    ?.takeIf { it.is_malicious != null || it.url_penalty != null }
                    ?.let { fromUrlResult(value, it) }
                TYPE_TEXT -> api.verifyEntity(
                    VerifyEntityPayload(
                        entity_type = TYPE_TEXT,
                        value = value,
                        user_id = userId,
                        content_text = value,
                        protection_mode = protection.wire
                    )
                ).data
                else -> api.verifyEntity(
                    VerifyEntityPayload(entity_type = entityType, value = value, user_id = userId)
                ).data
            }
        }.getOrNull()?.completed(entityType, value)
        return remote ?: offline(entityType, value)
    }

    private fun VerificationDto.completed(entityType: String, value: String): VerificationDto? {
        val level = risk_level.orDefault("").takeIf { it in RiskPolicy.LEVELS }
        if (credit_score == 0.0 && level != "CRITICAL") return null
        val filled = copy(
            entity_type = entity_type.orDefault(entityType),
            entity_value = entity_value.orDefault(value),
            risk_level = level ?: RiskPolicy.levelForScore(credit_score),
            message = message.orDefault("")
        )
        return if (filled == this) this else filled
    }

    private fun String?.orDefault(default: String): String = if (isNullOrBlank()) default else this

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
        val malicious = result.is_malicious == true
        val score = if (malicious) minOf(100.0 - penalty, MAX_CRITICAL_SCORE) else 100.0 - penalty
        val level = if (malicious) "CRITICAL" else RiskPolicy.levelForScore(score)
        return VerificationDto(
            entity_type = TYPE_DOMAIN,
            entity_value = result.normalized_url ?: value,
            credit_score = score,
            risk_level = level,
            trigger_sos = level == "CRITICAL",
            graph_depth = 0,
            message = PlainLanguage.describeThreat(result.threat_type, result.target_brand, malicious),
            is_whitelisted = result.is_whitelisted
        )
    }
}
