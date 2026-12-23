package vn.edu.hcmus.smartguard.domain

object PhoneValidator {
    private val VN_MOBILE = Regex("^0(3|5|7|8|9)\\d{8}$")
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

    private fun national(rest: String): String = "0" + rest.removePrefix("0")
}
