package vn.edu.hcmus.smartguard.domain

import vn.edu.hcmus.smartguard.data.remote.VerificationDto

object AlertReason {
    private const val LINKED = "Có liên kết với báo cáo lừa đảo đã xác minh."
    private const val CONTENT = "Nội dung có nhiều dấu hiệu lừa đảo."
    private const val MAX_LENGTH = 200
    private val WHITESPACE = Regex("\\s+")
    private val GENERIC = setOf(
        "thẩm định nhanh hoàn tất",
        "thẩm định hoàn tất",
        "thẩm định đa kênh bài đăng hoàn tất",
        "kiểm tra đường dẫn hoàn tất"
    )

    fun of(verdict: VerificationDto): String {
        val patterns = verdict.detected_patterns.orEmpty().map(::clean).filter { it.isNotEmpty() }.distinct()
        val message = clean(verdict.message)
        val reason = when {
            patterns.isNotEmpty() -> patterns.joinToString("; ")
            message.isNotEmpty() && message.lowercase().trimEnd('.') !in GENERIC -> message
            verdict.entity_type == "content_text" || verdict.entity_type == "domain" -> CONTENT
            else -> LINKED
        }
        return shorten(reason)
    }

    private fun clean(text: String?): String = text.orEmpty().replace(WHITESPACE, " ").trim()

    private fun shorten(text: String): String {
        if (text.length <= MAX_LENGTH) return text
        val head = text.take(MAX_LENGTH - 1)
        return (if (head.last().isHighSurrogate()) head.dropLast(1) else head) + "…"
    }
}
