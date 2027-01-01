package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AccountNumberTest {
    @Test
    fun plainNumberNeedsEightToSixteenDigits() {
        for (length in 0..20) {
            val number = "00001234567890123456".take(length)
            assertEquals("length=$length", number.takeIf { length in 8..16 }, AccountNumber.parse(number))
        }
    }

    @Test
    fun groupsNeedThreeToSevenDigits() {
        assertEquals("12345671234", AccountNumber.parse("1234567 1234"))
        assertEquals("1231234567", AccountNumber.parse("123 1234567"))
        for (raw in listOf("12 1234567", "12345678 123", "123 12345678", "1234567 12", "123 456 78", "1234 567 89", "1234 5678 9 0", "192.168.100.12")) {
            assertNull("raw=$raw", AccountNumber.parse(raw))
        }
    }

    @Test
    fun groupedTotalMustAlsoBeEightToSixteenDigits() {
        assertNull(AccountNumber.parse("1234 123"))
        assertEquals("12341234", AccountNumber.parse("1234 1234"))
        assertEquals("1234123412341234", AccountNumber.parse("1234 1234 1234 1234"))
        assertNull(AccountNumber.parse("1234 1234 1234 12341"))
    }

    @Test
    fun oneSeparatorKindIsAllowedAndSurroundingSpaceIsIgnored() {
        for (raw in listOf("1900 1234 567", "1900.1234.567", "1900-1234-567", " 1900 1234 567\n")) {
            assertEquals("raw=$raw", "19001234567", AccountNumber.parse(raw))
        }
        for (raw in listOf("1900 1234.567", "1900,1234,567", "1900/1234/567", "1900  1234", "1900 1234 ", "-1900 1234", "1900 1234a", "")) {
            val expected = "19001234".takeIf { raw == "1900 1234 " }
            assertEquals("raw=$raw", expected, AccountNumber.parse(raw))
        }
    }

    @Test
    fun moneyWrittenInThousandsIsNotAnAccount() {
        for (raw in listOf("50.000.000", "152.345.678", "150 000 000", "150-000-000", "1.000.000.000")) {
            assertNull("raw=$raw", AccountNumber.parse(raw))
        }
        assertEquals("101234567890", AccountNumber.parse("101 234 567 890"))
        assertEquals("1012345678000", AccountNumber.parse("1012 345 678 000"))
        assertEquals("1012345678", AccountNumber.parse("1012.345.678"))
    }

    @Test
    fun groupsOfFourMayEndWithOneOrTwoDigits() {
        assertEquals("1234567890123", AccountNumber.parse("1234.5678.9012.3"))
        assertEquals("19001234567890", AccountNumber.parse("1900-1234-5678-90"))
        assertEquals("9876543210", AccountNumber.parse("9876 5432 10"))
        assertEquals("9876543210", AccountNumber.parse("9876\u00A05432\u00A010"))
        assertEquals("1234567890", AccountNumber.parse("1234 5678 90"))
        assertEquals("123456789", AccountNumber.parse("1234 5678 9"))
        for (raw in listOf("1234 12", "1234 5678 9012 3456 7", "1234 5678 9012.34", "1234 5678.9012 34", "1234 5678  9012 34", "1234 5678 9012 345 6")) {
            assertNull("raw=$raw", AccountNumber.parse(raw))
        }
    }
}
