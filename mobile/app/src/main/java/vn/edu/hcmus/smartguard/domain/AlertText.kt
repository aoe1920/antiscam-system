package vn.edu.hcmus.smartguard.domain

object AlertText {
    private const val MAX_ENTITY_LENGTH = 80

    fun entity(raw: String): String {
        val value = raw.trim()
        return if (value.length <= MAX_ENTITY_LENGTH) value else value.take(MAX_ENTITY_LENGTH - 1) + "…"
    }

    fun banner(entity: String?, creditScore: Double, reason: String): String =
        if (entity == null) {
            "SOS khẩn cấp: $reason"
        } else {
            "Cảnh báo đỏ: ${entity(entity)}, ${RiskDisplay.formatScore(creditScore)} trên 100 điểm. $reason"
        }
}
