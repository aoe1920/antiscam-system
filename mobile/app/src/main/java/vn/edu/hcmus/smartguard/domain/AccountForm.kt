package vn.edu.hcmus.smartguard.domain

enum class AccountMode(val label: String) {
    LOGIN("Đăng nhập"),
    REGISTER("Đăng ký")
}

enum class AccountField {
    FULL_NAME,
    PHONE,
    EMAIL,
    PASSWORD,
    CONFIRM
}

data class LoginDraft(
    val phone: String = "",
    val password: String = ""
) {
    override fun toString(): String = "LoginDraft(redacted)"
}

data class RegisterDraft(
    val fullName: String = "",
    val phone: String = "",
    val email: String = "",
    val password: String = "",
    val confirm: String = ""
) {
    override fun toString(): String = "RegisterDraft(redacted)"
}

object AccountForm {
    const val PASSWORD_MIN = 6

    private val PHONE = Regex("^0\\d{9,10}$")
    private val DIGIT = Regex("\\d")
    private val EMAIL = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

    fun normalizePhone(raw: String): String = PhoneValidator.normalize(raw.trim())

    fun validateLogin(draft: LoginDraft): Map<AccountField, String> {
        val errors = linkedMapOf<AccountField, String>()
        phoneError(draft.phone)?.let { errors[AccountField.PHONE] = it }
        if (draft.password.isEmpty()) errors[AccountField.PASSWORD] = "Nhập mật khẩu."
        return errors
    }

    fun validateRegister(draft: RegisterDraft): Map<AccountField, String> {
        val errors = linkedMapOf<AccountField, String>()
        val name = draft.fullName.trim()
        when {
            name.length !in 2..100 -> errors[AccountField.FULL_NAME] = "Họ tên từ 2 đến 100 ký tự."
            DIGIT.containsMatchIn(name) -> errors[AccountField.FULL_NAME] = "Họ tên không chứa chữ số."
        }
        phoneError(draft.phone)?.let { errors[AccountField.PHONE] = it }
        val mail = draft.email.trim()
        if (mail.isNotEmpty() && !EMAIL.matches(mail)) errors[AccountField.EMAIL] = "Email chưa đúng định dạng."
        val passwordError = when {
            draft.password.length < PASSWORD_MIN -> "Mật khẩu ít nhất $PASSWORD_MIN ký tự."
            draft.password.isBlank() -> "Mật khẩu không được chỉ có khoảng trắng."
            else -> null
        }
        if (passwordError != null) {
            errors[AccountField.PASSWORD] = passwordError
        } else if (draft.confirm != draft.password) {
            errors[AccountField.CONFIRM] = "Mật khẩu nhập lại không khớp."
        }
        return errors
    }

    private fun phoneError(raw: String): String? =
        if (PHONE.matches(normalizePhone(raw))) null else "Số điện thoại phải có 10 hoặc 11 chữ số."
}
