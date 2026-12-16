package vn.edu.hcmus.smartguard.domain

object EntityTypeGuesser {
    private val ACCOUNT = Regex("^\\d{8,16}$")
    private val URL_LIKE = Regex("^(https?://|www\\.)\\S+$|^[a-zA-Z0-9-]+(\\.[a-zA-Z0-9-]+)+(/\\S*)?$")

    fun guess(raw: String): String {
        val value = raw.trim()
        return when {
            PhoneValidator.isValid(value) -> "phone_number"
            ACCOUNT.matches(value) -> "bank_account"
            URL_LIKE.matches(value) -> "domain"
            else -> "content_text"
        }
    }
}
