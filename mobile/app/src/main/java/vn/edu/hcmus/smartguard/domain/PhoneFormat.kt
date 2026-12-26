package vn.edu.hcmus.smartguard.domain

object PhoneFormat {
    private val HOTLINE_SHORT = Regex("^(1800|1900)(\\d{4})$")
    private val HOTLINE_LONG = Regex("^(1800|1900)(\\d{3})(\\d{3})$")
    private val BIG_CITY = Regex("^(02[48])(\\d{4})(\\d{4})$")
    private val PROVINCE = Regex("^(02\\d{2})(\\d{3})(\\d{4})$")
    private val MINISTRY = Regex("^(069)(\\d{3})(\\d{3,5})$")
    private val MOBILE = Regex("^(0\\d{3})(\\d{3})(\\d{3})$")
    private val FORMATS = listOf(HOTLINE_SHORT, HOTLINE_LONG, BIG_CITY, PROVINCE, MINISTRY, MOBILE)

    fun format(raw: String): String {
        val number = PhoneValidator.normalize(raw)
        val match = FORMATS.firstNotNullOfOrNull { it.find(number) } ?: return raw.trim()
        return match.groupValues.drop(1).joinToString(" ")
    }
}
