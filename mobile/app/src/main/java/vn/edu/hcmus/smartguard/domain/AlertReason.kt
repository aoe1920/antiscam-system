package vn.edu.hcmus.smartguard.domain

import vn.edu.hcmus.smartguard.data.remote.VerificationDto

object AlertReason {
    private const val LINKED = "Có liên kết với báo cáo lừa đảo đã xác minh."
    private const val CONTENT = "Nội dung có nhiều dấu hiệu lừa đảo."
    private const val MAX_LENGTH = 200
    private val GENERIC = Regex("^(?:thẩm định|kiểm tra).*hoàn tất[.]*$")

    fun of(verdict: VerificationDto): String {
        val patterns = verdict.detected_patterns.orEmpty().map(PlainLanguage::clean).filter { it.isNotEmpty() }.distinct()
        val tactics = PlainLanguage.tactics(verdict.detected_tactics)
        val message = PlainLanguage.clean(verdict.message)
        val reason = when {
            patterns.isNotEmpty() -> patterns.joinToString("; ")
            tactics.isNotEmpty() -> tactics.joinToString("; ")
            message.isNotEmpty() && !isGeneric(message) -> message
            verdict.entity_type == "content_text" || verdict.entity_type == "domain" -> CONTENT
            else -> LINKED
        }
        return shorten(reason)
    }

    fun isGeneric(message: String): Boolean = GENERIC.matches(message.lowercase())

    private fun shorten(text: String): String {
        if (text.length <= MAX_LENGTH) return text
        val head = text.take(MAX_LENGTH - 1)
        return (if (head.last().isHighSurrogate()) head.dropLast(1) else head) + "…"
    }
}
