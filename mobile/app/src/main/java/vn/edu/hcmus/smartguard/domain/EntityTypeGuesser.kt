package vn.edu.hcmus.smartguard.domain

object EntityTypeGuesser {
    private val URL_LIKE = Regex(
        "^(https?://|www\\.)\\S+$|^(?=[^:/?#]*[a-z])[a-z0-9-]+(\\.[a-z0-9-]+)+(:\\d+)?([/?#]\\S*)?$",
        RegexOption.IGNORE_CASE
    )

    fun guess(raw: String): String {
        val value = raw.trim()
        return when {
            PhoneValidator.isLookupNumber(value) -> "phone_number"
            URL_LIKE.matches(value) -> "domain"
            AccountNumber.parse(value) != null -> "bank_account"
            else -> "content_text"
        }
    }
}
