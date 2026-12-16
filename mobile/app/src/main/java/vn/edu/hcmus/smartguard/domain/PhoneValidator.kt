package vn.edu.hcmus.smartguard.domain

object PhoneValidator {
    private val VN_MOBILE = Regex("^0(3|5|7|8|9)\\d{8}$")

    fun normalize(raw: String): String {
        val s = raw.trim().replace(" ", "").replace(".", "").replace("-", "")
        return when {
            s.startsWith("+84") -> "0" + s.substring(3)
            s.startsWith("84") && s.length == 11 -> "0" + s.substring(2)
            else -> s
        }
    }

    fun isValid(raw: String): Boolean = VN_MOBILE.matches(normalize(raw))
}
