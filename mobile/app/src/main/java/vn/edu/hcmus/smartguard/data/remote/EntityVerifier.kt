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
        protection: ProtectionMode = ProtectionMode.STRICT,
        ownerApi: OwnerApi? = null
    ): VerificationDto {
        val value = when (entityType) {
            TYPE_PHONE -> PhoneValidator.normalize(rawValue)
            TYPE_BANK -> AccountNumber.parse(rawValue) ?: rawValue.trim()
            TYPE_DOMAIN -> rawValue.trim().replace(SCHEME) { it.value.lowercase() }
            else -> rawValue.trim()
        }
        val cleanUserId = userId?.trim()?.takeIf { it.isNotEmpty() }
        suspend fun runCall(service: SmartGuardApiService): VerificationDto? = when (entityType) {
            TYPE_DOMAIN -> service.verifyUrl(UrlInspectPayload(url = value, user_id = cleanUserId)).data
                ?.takeIf { it.is_malicious != null || it.url_penalty != null }
                ?.let { fromUrlResult(value, it) }
            TYPE_TEXT -> service.verifyEntity(
                VerifyEntityPayload(
                    entity_type = TYPE_TEXT,
                    value = value,
                    user_id = cleanUserId,
                    content_text = value,
                    protection_mode = protection.wire
                )
            ).data
            else -> service.verifyEntity(
                VerifyEntityPayload(entity_type = entityType, value = value, user_id = cleanUserId)
            ).data
        }
        val remote = runSuspendCatching {
            if (cleanUserId != null && ownerApi != null) {
                ownerApi.call(cleanUserId, ::runCall)
            } else {
                runCall(api)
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
        if (entityType == TYPE_PHONE || entityType == TYPE_BANK) {
            LocalOfflineBlacklist.checkOffline(entityType, value)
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
        val fallbackScore = if (malicious) minOf(100.0 - penalty, MAX_CRITICAL_SCORE) else 100.0 - penalty
        val score = result.credit_score?.takeIf { it.isFinite() } ?: fallbackScore
        val level = result.risk_level?.takeIf { it in RiskPolicy.LEVELS }
            ?: if (malicious) "CRITICAL" else RiskPolicy.levelForScore(score)
        val shortLinkNote = when {
            result.is_short_link == true && !result.destination_domain.isNullOrBlank() ->
                " (trang đích: ${result.destination_domain})"
            result.is_short_link == true && result.is_partial_result == true ->
                " (chưa xem được trang đích)"
            else -> ""
        }
        return VerificationDto(
            entity_type = TYPE_DOMAIN,
            entity_value = result.normalized_url ?: value,
            credit_score = score,
            risk_level = level,
            trigger_sos = level == "CRITICAL",
            graph_depth = result.graph_depth ?: 0,
            message = PlainLanguage.describeThreat(result.threat_type, result.target_brand, malicious) + shortLinkNote,
            is_whitelisted = result.is_whitelisted,
            what_if_scenarios = result.what_if_scenarios,
            score_explanation = result.score_explanation,
            graph_path = result.graph_path,
            graph_note = result.graph_note
        )
    }
}
