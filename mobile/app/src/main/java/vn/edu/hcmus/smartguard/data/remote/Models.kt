package vn.edu.hcmus.smartguard.data.remote

data class VerifyEntityPayload(
    val entity_type: String,
    val value: String,
    val channel: String = "ANDROID",
    val user_id: String? = null,
    val content_text: String? = null
)

data class UrlInspectPayload(
    val url: String
)

data class UrlInspectDto(
    val normalized_url: String?,
    val domain: String?,
    val is_malicious: Boolean?,
    val threat_type: String?,
    val target_brand: String?,
    val url_penalty: Double?,
    val is_partial_result: Boolean?,
    val note: String?,
    val is_whitelisted: Boolean? = null
)

data class VietQrPayload(
    val qr_payload: String
)

data class VietQrRiskDto(
    val credit_score: Double,
    val risk_level: String,
    val trigger_sos: Boolean,
    val is_whitelisted: Boolean? = null
)

data class VietQrDataDto(
    val bank_bin: String?,
    val bank_name: String?,
    val account_number: String?,
    val amount: Double?,
    val purpose: String?,
    val account_verification: VietQrRiskDto?
)

data class SosTriggerPayload(
    val user_id: String,
    val suspicious_entity: String,
    val credit_score: Double,
    val incident_type: String = "HIGH_RISK_CALL_OR_TRANSFER",
    val lat: Double? = null,
    val lng: Double? = null
)

data class RegisterDevicePayload(
    val user_phone: String,
    val fcm_token: String,
    val device_state: String = "ONLINE"
)

data class LinkGuardianPayload(
    val user_phone: String,
    val guardian_phone: String,
    val relationship: String
)

data class ConfirmGuardianPayload(
    val user_phone: String,
    val guardian_phone: String
)

data class VerificationDto(
    val entity_type: String,
    val entity_value: String,
    val credit_score: Double,
    val risk_level: String,
    val trigger_sos: Boolean,
    val graph_depth: Int,
    val message: String,
    val detected_patterns: List<String?>? = null,
    val is_whitelisted: Boolean? = null,
    val detected_tactics: List<String?>? = null,
    val penalties: PenaltyBreakdownDto? = null,
    val what_if_scenarios: List<String?>? = null,
    val extracted_entities: ExtractedEntitiesDto? = null
)

data class ApiEnvelope<T>(
    val success: Boolean,
    val data: T?,
    val message: String?
)
