package vn.edu.hcmus.smartguard.domain

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

enum class RiskTone { SAFE, UNKNOWN, CAUTION, HIGH_RISK, CRITICAL }

data class RiskDisplay(
    val tone: RiskTone,
    val label: String,
    val score: String,
    val caption: String,
    val range: String
) {
    companion object {
        private const val NO_SCORE = "–"
        private const val SCORE_CAPTION = "trên 100 điểm"

        val UNVERIFIED = RiskDisplay(RiskTone.UNKNOWN, "Chưa xác thực được", NO_SCORE, "chưa xác thực", "Cần thử lại")
        const val RAISED = "Nâng mức do có dấu hiệu lừa đảo"
        private val SEVERITY = listOf("SAFE", "CAUTION", "HIGH_RISK", "CRITICAL")
        private val NO_RECORD =
            RiskDisplay(RiskTone.UNKNOWN, "Chưa có dữ liệu ghi nhận", NO_SCORE, "chưa có ghi nhận", "Cần cảnh giác")
        private val UNKNOWN = RiskDisplay(RiskTone.UNKNOWN, "Chưa rõ", NO_SCORE, "chưa có điểm", "Cần cảnh giác")

        fun of(riskLevel: String?, creditScore: Double?, whitelisted: Boolean?): RiskDisplay {
            if (RiskPolicy.isUnverified(riskLevel)) return UNVERIFIED
            val level = riskLevel?.takeIf { it in RiskPolicy.LEVELS } ?: creditScore?.let(RiskPolicy::levelForScore)
            val score = creditScore?.let(::formatScore) ?: NO_SCORE
            return when (level) {
                "SAFE" -> if (whitelisted == true) {
                    RiskDisplay(RiskTone.SAFE, "An toàn", score, SCORE_CAPTION, "Đã xác minh chính thức")
                } else {
                    NO_RECORD
                }
                "CAUTION" -> RiskDisplay(RiskTone.CAUTION, "Thận trọng", score, SCORE_CAPTION, rangeFor(level, creditScore, "50–79"))
                "HIGH_RISK" -> RiskDisplay(RiskTone.HIGH_RISK, "Nguy cơ cao", score, SCORE_CAPTION, rangeFor(level, creditScore, "25–49"))
                "CRITICAL" -> RiskDisplay(RiskTone.CRITICAL, "Nguy hiểm", score, SCORE_CAPTION, rangeFor(level, creditScore, "0–24"))
                else -> UNKNOWN
            }
        }

        private fun rangeFor(level: String, score: Double?, range: String): String {
            val raised = score != null && SEVERITY.indexOf(level) > SEVERITY.indexOf(RiskPolicy.levelForScore(score))
            return if (raised) RAISED else range
        }

        fun formatScore(score: Double): String =
            DecimalFormat("0.#", DecimalFormatSymbols(Locale.US).apply { decimalSeparator = ',' })
                .format(score.coerceIn(0.0, 100.0))
    }
}
