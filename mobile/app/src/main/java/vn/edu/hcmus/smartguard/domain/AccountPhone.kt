package vn.edu.hcmus.smartguard.domain

object AccountPhone {
    fun of(session: Session?, now: Long = System.currentTimeMillis()): String? {
        val user = session?.takeUnless { it.isExpired(now) }?.user ?: return null
        return PhoneValidator.normalize(user.phone).takeIf(PhoneValidator::isValid)
    }

    fun toSave(saved: String?, account: String?): String? {
        if (account == null || !PhoneValidator.isValid(account)) return null
        return PhoneValidator.normalize(account).takeIf { it != saved }
    }
}
