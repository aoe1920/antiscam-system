package vn.edu.hcmus.smartguard.data.remote

data class VerifyEntityPayload(
    val entity_type: String,
    val value: String,
    val channel: String = "ANDROID",
    val user_id: String? = null,
    val content_text: String? = null,
    val protection_mode: String? = null
)

data class UrlInspectPayload(
    val url: String,
    val user_id: String? = null,
    val channel: String = "ANDROID"
)

data class ScoreComponentDto(
    val key: String? = null,
    val label: String? = null,
    val penalty: Double? = null,
    val weight: Double? = null,
    val deduction: Double? = null,
    val evidence: List<String?>? = null
)

data class ScoreAdjustmentDto(
    val code: String? = null,
    val label: String? = null,
    val deduction: Double? = null,
    val risk_level: String? = null
)

data class ScoreExplanationDto(
    val base_score: Double? = null,
    val components: List<ScoreComponentDto?>? = null,
    val adjustments: List<ScoreAdjustmentDto?>? = null,
    val final_score: Double? = null,
    val risk_level: String? = null
)

data class GraphPathNodeDto(
    val id: String? = null,
    val type: String? = null,
    val label: String? = null,
    val incident_type: String? = null,
    val incident_label: String? = null
)

data class GraphPathEdgeDto(
    val source: String? = null,
    val target: String? = null,
    val label: String? = null
)

data class GraphPathDto(
    val steps: Int? = null,
    val nodes: List<GraphPathNodeDto?>? = null,
    val edges: List<GraphPathEdgeDto?>? = null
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
    val is_whitelisted: Boolean? = null,
    val credit_score: Double? = null,
    val risk_level: String? = null,
    val graph_depth: Int? = null,
    val what_if_scenarios: List<String?>? = null,
    val score_explanation: ScoreExplanationDto? = null,
    val graph_path: GraphPathDto? = null,
    val graph_note: String? = null,
    val is_short_link: Boolean? = null,
    val destination_domain: String? = null,
    val destination_url: String? = null
)

data class VietQrPayload(
    val qr_payload: String,
    val user_id: String? = null,
    val channel: String = "ANDROID"
)

data class VietQrRiskDto(
    val credit_score: Double,
    val risk_level: String,
    val trigger_sos: Boolean,
    val is_whitelisted: Boolean? = null,
    val what_if_scenarios: List<String?>? = null,
    val graph_depth: Int? = null,
    val score_explanation: ScoreExplanationDto? = null,
    val graph_path: GraphPathDto? = null,
    val graph_note: String? = null
)

data class VietQrDataDto(
    val bank_bin: String?,
    val bank_name: String?,
    val account_number: String?,
    val amount: Double?,
    val purpose: String?,
    val account_verification: VietQrRiskDto?,
    val bank_logo_url: String? = null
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
    val device_state: String = "ONLINE",
    val device_id: String? = null,
    val capabilities: List<String> = emptyList()
)

data class UnregisterDevicePayload(
    val user_phone: String,
    val fcm_token: String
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
    val extracted_entities: ExtractedEntitiesDto? = null,
    val score_explanation: ScoreExplanationDto? = null,
    val graph_path: GraphPathDto? = null,
    val graph_note: String? = null
)

data class ApiEnvelope<T>(
    val success: Boolean,
    val data: T?,
    val message: String?
)
