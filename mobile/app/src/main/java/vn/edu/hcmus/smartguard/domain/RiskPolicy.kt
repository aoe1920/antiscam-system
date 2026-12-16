package vn.edu.hcmus.smartguard.domain

/**
 * Một điều kiện "báo đỏ" duy nhất cho mọi kênh (tra cứu, thông báo, cuộc gọi, VietQR)
 * và cách quy điểm phạt URL về thang điểm tín nhiệm của backend (scoring_service.py).
 */
object RiskPolicy {
    const val THRESHOLD_SAFE = 80.0
    const val THRESHOLD_CAUTION = 50.0
    const val THRESHOLD_HIGH_RISK = 25.0

    /** Mức app tự gán khi không gọi được backend và không có trong danh sách đen cục bộ. */
    const val LEVEL_UNVERIFIED = "UNVERIFIED_OFFLINE"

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
