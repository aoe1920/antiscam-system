package vn.edu.hcmus.smartguard.domain

object AlertText {
    private const val MAX_ENTITY_LENGTH = 80

    fun entity(raw: String): String {
        val value = raw.trim()
        return if (value.length <= MAX_ENTITY_LENGTH) value else value.take(MAX_ENTITY_LENGTH - 1) + "…"
    }

    fun subject(alert: RedAlert): String =
        "${alert.label}, ${RiskDisplay.formatScore(alert.creditScore)} trên 100 điểm."

    fun details(alert: RedAlert): String = "${subject(alert)} ${alert.reason}"
}
