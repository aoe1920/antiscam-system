package vn.edu.hcmus.smartguard.domain

object AccountNumber {
    private val PLAIN = Regex("^\\d{8,16}$")
    private val GROUPED = Regex("^\\d{3,7}([ .-])\\d{3,7}(?:\\1\\d{3,7})*$")
    private val GROUPED_BY_FOUR = Regex("^\\d{4}([ .-])\\d{4}(?:\\1\\d{4})*\\1\\d{1,2}$")
    private val THOUSANDS = Regex("^\\d{1,3}(?:[ .-]\\d{3})+$")
    private val NON_BREAKING_SPACE = Regex("[\\u00A0\\u202F]")

    fun parse(raw: String): String? {
        val value = raw.replace(NON_BREAKING_SPACE, " ").trim()
        if (PLAIN.matches(value)) return value
        if (!GROUPED.matches(value) && !GROUPED_BY_FOUR.matches(value) || looksLikeAmount(value)) return null
        return value.filter { it.isDigit() }.takeIf { PLAIN.matches(it) }
    }

    private fun looksLikeAmount(value: String): Boolean =
        THOUSANDS.matches(value) && ('.' in value || value.endsWith("000"))
}
