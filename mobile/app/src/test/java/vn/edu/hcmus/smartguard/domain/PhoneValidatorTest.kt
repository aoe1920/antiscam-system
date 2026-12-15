package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneValidatorTest {
    @Test
    fun normalizeConvertsCountryCode() {
        assertEquals("0912345678", PhoneValidator.normalize("+84912345678"))
        assertEquals("0912345678", PhoneValidator.normalize("84912345678"))
        assertEquals("0912345678", PhoneValidator.normalize(" 0912 345.678 "))
    }

    @Test
    fun validAcceptsVietnameseMobile() {
        assertTrue(PhoneValidator.isValid("0912345678"))
        assertTrue(PhoneValidator.isValid("+84 332 123 456"))
    }

    @Test
    fun invalidRejectsWrongFormat() {
        assertFalse(PhoneValidator.isValid(""))
        assertFalse(PhoneValidator.isValid("091234567"))
        assertFalse(PhoneValidator.isValid("0212345678"))
        assertFalse(PhoneValidator.isValid("abcdefghij"))
    }
}
