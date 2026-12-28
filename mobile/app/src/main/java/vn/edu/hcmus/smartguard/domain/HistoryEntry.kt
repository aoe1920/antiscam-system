package vn.edu.hcmus.smartguard.domain

import java.text.Normalizer
import java.time.ZoneId

data class HistoryEntry(
    val type: String,
    val value: String,
    val risk: RiskDisplay,
    val score: String,
    val time: String?
) {
    fun matches(query: String): Boolean {
        val words = fold(query).split(WHITESPACE).filter { it.isNotEmpty() }
        val digits = query.filterNot { it.isWhitespace() || it in ".-()" }
        if (DIGITS.matches(digits) && digits in value.filter(Char::isDigit)) return true
        val text = fold("$type $value ${risk.label} $score")
        return words.all { it in text }
    }

    companion object {
        private val WHITESPACE = Regex("\\s+")
        private val DIGITS = Regex("^\\d{3,}$")
        private val MARKS = Regex("\\p{Mn}+")
        private val TYPES = mapOf(
            "phone_number" to "SĐT",
            "bank_account" to "STK",
            "qr_code" to "QR",
            "vietqr" to "QR",
            "content_text" to "Nội dung",
            "post_content" to "Nội dung",
            "text" to "Nội dung",
            "url" to "Link",
            "domain" to "Link"
        )

        fun from(record: Map<String, Any?>, zone: ZoneId = ZoneId.systemDefault()): HistoryEntry {
            val type = record["entity_type"] as? String
            val value = (record["entity_value"] as? String)?.trim().orEmpty()
            val risk = RiskDisplay.of(
                riskLevel = record["risk_level"] as? String,
                creditScore = (record["credit_score"] as? Number)?.toDouble(),
                whitelisted = record["is_whitelisted"] as? Boolean
            )
            return HistoryEntry(
                type = TYPES[type] ?: "Khác",
                value = if (type == "phone_number") PhoneFormat.format(value) else value.ifEmpty { "–" },
                risk = risk,
                score = if (risk.tone == RiskTone.UNKNOWN) "Chưa rõ" else "${risk.score}/100",
                time = ServerTime.parse(record["created_at"] as? String)?.let { ServerTime.short(it, zone) }
            )
        }

        private fun fold(text: String): String =
            Normalizer.normalize(text, Normalizer.Form.NFD).replace(MARKS, "").lowercase().replace('đ', 'd')
    }
}
