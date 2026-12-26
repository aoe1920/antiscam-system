package vn.edu.hcmus.smartguard.domain

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

enum class RiskTone { SAFE, UNKNOWN, CAUTION, HIGH_RISK, CRITICAL }

data class RiskDisplay(val tone: RiskTone, val label: String, val score: String, val caption: String) {
    companion object {
        private const val NO_SCORE = "–"

        fun of(riskLevel: String?, creditScore: Double?, whitelisted: Boolean?): RiskDisplay {
            if (RiskPolicy.isUnverified(riskLevel)) {
                return RiskDisplay(RiskTone.UNKNOWN, "Chưa xác thực được", NO_SCORE, "chưa xác thực")
            }
            val level = riskLevel?.takeIf { it in KNOWN_LEVELS } ?: creditScore?.let(RiskPolicy::levelForScore)
            val score = creditScore?.let(::format) ?: NO_SCORE
            return when (level) {
                "SAFE" -> if (whitelisted == true) {
                    RiskDisplay(RiskTone.SAFE, "An toàn", score, SCORE_CAPTION)
                } else {
                    RiskDisplay(RiskTone.UNKNOWN, "Chưa có dữ liệu ghi nhận", NO_SCORE, "chưa có ghi nhận")
                }
                "CAUTION" -> RiskDisplay(RiskTone.CAUTION, "Thận trọng", score, SCORE_CAPTION)
                "HIGH_RISK" -> RiskDisplay(RiskTone.HIGH_RISK, "Nguy cơ cao", score, SCORE_CAPTION)
                "CRITICAL" -> RiskDisplay(RiskTone.CRITICAL, "Nguy hiểm", score, SCORE_CAPTION)
                else -> RiskDisplay(RiskTone.UNKNOWN, "Chưa rõ", NO_SCORE, "chưa có điểm")
            }
        }

        private const val SCORE_CAPTION = "trên 100 điểm"
        private val KNOWN_LEVELS = setOf("SAFE", "CAUTION", "HIGH_RISK", "CRITICAL")

        private fun format(score: Double): String =
            DecimalFormat("0.#", DecimalFormatSymbols(Locale.US).apply { decimalSeparator = ',' })
                .format(score.coerceIn(0.0, 100.0))
    }
}
