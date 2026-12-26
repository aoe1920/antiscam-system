package vn.edu.hcmus.smartguard.domain

object PhoneValidator {
    private val VN_MOBILE = Regex("^0(3|5|7|8|9)\\d{8}$")
    private val LANDLINE = Regex("^02\\d{9}$")
    private val MINISTRY = Regex("^069\\d{6,8}$")
    private val EMERGENCY = Regex("^11[1345]$")
    private val HOTLINE_PREFIX = Regex("^(1800|1900)")
    private val HOTLINE = Regex("^(1800|1900)(\\d{4}|\\d{6})$")
    private val SEPARATORS = Regex("[\\s\\u00A0\\u202F().-]")

    fun normalize(raw: String): String {
        val s = raw.replace(SEPARATORS, "")
        return when {
            s.startsWith("+84") -> national(s.substring(3))
            s.startsWith("0084") -> national(s.substring(4))
            s.startsWith("84") && s.length == 11 -> "0" + s.substring(2)
            else -> s
        }
    }

    fun isValid(raw: String): Boolean = VN_MOBILE.matches(normalize(raw))

    fun isLookupNumber(raw: String): Boolean {
        val value = raw.trim()
        val number = normalize(value)
        return VN_MOBILE.matches(number) ||
            LANDLINE.matches(number) ||
            MINISTRY.matches(number) ||
            EMERGENCY.matches(value) ||
            HOTLINE_PREFIX.containsMatchIn(value) && HOTLINE.matches(number)
    }

    private fun national(rest: String): String = "0" + rest.removePrefix("0")
}
