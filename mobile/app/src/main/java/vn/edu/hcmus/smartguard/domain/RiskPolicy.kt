package vn.edu.hcmus.smartguard.domain

object RiskPolicy {
    const val THRESHOLD_SAFE = 80.0
    const val THRESHOLD_CAUTION = 50.0
    const val THRESHOLD_HIGH_RISK = 25.0

    const val LEVEL_UNVERIFIED = "UNVERIFIED_OFFLINE"

    val LEVELS = setOf("SAFE", "CAUTION", "HIGH_RISK", "CRITICAL")

    fun isUnverified(riskLevel: String?): Boolean = riskLevel == LEVEL_UNVERIFIED

    fun isDangerous(riskLevel: String?, creditScore: Double?, triggerSos: Boolean?): Boolean =
        riskLevel == "CRITICAL" ||
            (creditScore != null && creditScore < THRESHOLD_HIGH_RISK) ||
            triggerSos == true

    fun levelForScore(score: Double): String = when {
        score >= THRESHOLD_SAFE -> "SAFE"
        score >= THRESHOLD_CAUTION -> "CAUTION"
        score >= THRESHOLD_HIGH_RISK -> "HIGH_RISK"
        else -> "CRITICAL"
    }
}
