package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountFormTest {
    private val validRegister = RegisterDraft(
        fullName = "Trần Thị B",
        phone = "0912345678",
        email = "",
        password = "abcdef",
        confirm = "abcdef"
    )

    @Test
    fun loginAcceptsValidPhonesWithCountryCodeAndSeparators() {
        for (phone in listOf("0912345678", "+84 912 345 678", "84912345678", "0084.912.345.678", "02812345678")) {
            assertEquals(emptyMap<AccountField, String>(), AccountForm.validateLogin(LoginDraft(phone, "x")))
        }
    }

    @Test
    fun loginReportsInvalidPhoneAndEmptyPassword() {
        val errors = AccountForm.validateLogin(LoginDraft(phone = "12345", password = ""))
        assertEquals(setOf(AccountField.PHONE, AccountField.PASSWORD), errors.keys)
        assertEquals("Số điện thoại phải có 10 hoặc 11 chữ số.", errors[AccountField.PHONE])
        assertEquals("Nhập mật khẩu.", errors[AccountField.PASSWORD])
    }

    @Test
    fun registerAcceptsValidDraftWithAndWithoutEmail() {
        assertEquals(emptyMap<AccountField, String>(), AccountForm.validateRegister(validRegister))
        assertEquals(
            emptyMap<AccountField, String>(),
            AccountForm.validateRegister(validRegister.copy(email = "user@example.com"))
        )
        assertEquals(
            emptyMap<AccountField, String>(),
            AccountForm.validateRegister(validRegister.copy(fullName = "An"))
        )
        assertEquals(
            emptyMap<AccountField, String>(),
            AccountForm.validateRegister(validRegister.copy(fullName = "A".repeat(100)))
        )
    }

    @Test
    fun registerValidatesFullNameBoundariesAndDigits() {
        assertEquals(
            setOf(AccountField.FULL_NAME),
            AccountForm.validateRegister(validRegister.copy(fullName = " A ")).keys
        )
        assertEquals(
            setOf(AccountField.FULL_NAME),
            AccountForm.validateRegister(validRegister.copy(fullName = "A".repeat(101))).keys
        )
        val digitError = AccountForm.validateRegister(validRegister.copy(fullName = "Bao 123"))
        assertEquals(setOf(AccountField.FULL_NAME), digitError.keys)
        assertEquals("Họ tên không chứa chữ số.", digitError[AccountField.FULL_NAME])
    }

    @Test
    fun registerValidatesEmailPasswordAndConfirm() {
        assertEquals(
            setOf(AccountField.EMAIL),
            AccountForm.validateRegister(validRegister.copy(email = "a@b")).keys
        )
        assertEquals(
            setOf(AccountField.PASSWORD),
            AccountForm.validateRegister(validRegister.copy(password = "abcde", confirm = "abcde")).keys
        )
        val blankPassword = AccountForm.validateRegister(validRegister.copy(password = "      ", confirm = "      "))
        assertEquals(setOf(AccountField.PASSWORD), blankPassword.keys)
        assertEquals("Mật khẩu không được chỉ có khoảng trắng.", blankPassword[AccountField.PASSWORD])

        val mismatch = AccountForm.validateRegister(validRegister.copy(confirm = "abcdeg"))
        assertEquals(setOf(AccountField.CONFIRM), mismatch.keys)
        assertEquals("Mật khẩu nhập lại không khớp.", mismatch[AccountField.CONFIRM])
    }

    @Test
    fun registerDoesNotReportConfirmMismatchWhenPasswordIsInvalid() {
        val errors = AccountForm.validateRegister(validRegister.copy(password = "abc", confirm = "xyz"))
        assertEquals(setOf(AccountField.PASSWORD), errors.keys)
        assertFalse(AccountField.CONFIRM in errors)
    }

    @Test
    fun normalizePhoneUsesPhoneValidatorRules() {
        assertEquals("0912345678", AccountForm.normalizePhone("  +84 912-345.678 "))
        assertEquals("0912345678", AccountForm.normalizePhone("84912345678"))
        assertEquals("0912345678", AccountForm.normalizePhone("0084912345678"))
    }

    @Test
    fun draftsDoNotLeakSecretsInToString() {
        val login = LoginDraft("0912345678", "my-secret-pw")
        val register = validRegister.copy(password = "my-secret-pw", confirm = "my-secret-pw")
        assertFalse(login.toString().contains("my-secret-pw"))
        assertFalse(login.toString().contains("0912345678"))
        assertFalse(register.toString().contains("my-secret-pw"))
        assertFalse(register.toString().contains("0912345678"))
        assertTrue(AccountForm.PASSWORD_MIN == 6)
    }
}
