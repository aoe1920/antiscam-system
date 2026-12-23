package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneValidatorBoundaryTest {
    @Test
    fun onlyTenDigitsAreAccepted() {
        for (length in 0..15) {
            val number = "0912345678901234".take(length)
            assertEquals("length=$length", length == 10, PhoneValidator.isValid(number))
        }
    }

    @Test
    fun onlyMobilePrefixesAreAccepted() {
        val mobile = setOf('3', '5', '7', '8', '9')
        for (digit in '0'..'9') {
            assertEquals("prefix=0$digit", digit in mobile, PhoneValidator.isValid("0${digit}12345678"))
            assertEquals("prefix=+84$digit", digit in mobile, PhoneValidator.isValid("+84${digit}12345678"))
        }
    }

    @Test
    fun numberMustStartWithZeroAfterNormalization() {
        for (raw in listOf("1912345678", "9123456780", "+85912345678", "85912345678")) {
            assertFalse("raw=$raw", PhoneValidator.isValid(raw))
        }
    }

    @Test
    fun bareCountryCodeIsConvertedOnlyAtElevenDigits() {
        assertEquals("8491234567", PhoneValidator.normalize("8491234567"))
        assertEquals("0912345678", PhoneValidator.normalize("84912345678"))
        assertEquals("849123456789", PhoneValidator.normalize("849123456789"))
        assertEquals("0849123456", PhoneValidator.normalize("0849123456"))
    }

    @Test
    fun plusCountryCodeKeepsWrongLengthsInvalid() {
        for (raw in listOf("+84", "+849", "+8491234567", "+849123456789")) {
            assertFalse("raw=$raw", PhoneValidator.isValid(raw))
        }
        assertTrue(PhoneValidator.isValid("+84912345678"))
    }

    @Test
    fun supportedSeparatorsAreRemovedAnywhere() {
        for (raw in listOf("0912.345.678", "0912-345-678", "0912 345 678", "0 9 1 2 3 4 5 6 7 8", "0912..345--678", "+84.912.345.678", "\t0912345678\n")) {
            assertEquals("raw=$raw", "0912345678", PhoneValidator.normalize(raw))
        }
    }

    @Test
    fun separatorsAloneBecomeEmpty() {
        for (raw in listOf("", " ", "-", ".", " .-. ", "\n\t")) {
            assertEquals("raw='$raw'", "", PhoneValidator.normalize(raw))
            assertFalse("raw='$raw'", PhoneValidator.isValid(raw))
        }
    }

    @Test
    fun lettersAndSymbolsAreNeverValid() {
        for (raw in listOf("091234567a", "O912345678", "0912345678;", "0912/345678", "*0912345678", "#0912345678", "++84912345678")) {
            assertFalse("raw=$raw", PhoneValidator.isValid(raw))
        }
    }

    @Test
    fun normalizingTwiceChangesNothing() {
        for (raw in listOf("+84912345678", "84912345678", "0912 345 678", "84849123456", "+8484912345678", "1900", "", "abc")) {
            val once = PhoneValidator.normalize(raw)
            assertEquals("raw=$raw", once, PhoneValidator.normalize(once))
        }
    }

    @Test
    fun landlinesAndHotlinesAreKeptButNotValidMobiles() {
        for ((raw, expected) in mapOf("+842838354266" to "02838354266", "1900 1234" to "19001234", "113" to "113")) {
            assertEquals(expected, PhoneValidator.normalize(raw))
            assertFalse(raw, PhoneValidator.isValid(raw))
        }
    }

    @Test
    fun veryLongInputIsRejected() {
        assertFalse(PhoneValidator.isValid("0912345678".repeat(10_000)))
    }

    @Test
    fun otherCommonWaysToWriteTheSameNumber() {
        for (raw in listOf("+840912345678", "+84 (0) 912 345 678", "0084912345678", "(0912) 345 678", "0912\u00A0345\u00A0678", "0912\u202F345\u202F678", "0912\t345\t678")) {
            assertEquals("raw=$raw", "0912345678", PhoneValidator.normalize(raw))
        }
    }

    @Test
    fun embeddedPlus84IsNotNormalizedOrAccepted() {
        val cases = mapOf(
            "0912345+8478" to "0912345+8478",
            "1+84912345678" to "1+84912345678",
            "+84+8491234567" to "0+8491234567"
        )
        for ((raw, expected) in cases) {
            assertEquals("raw=$raw", expected, PhoneValidator.normalize(raw))
            assertFalse("raw=$raw", PhoneValidator.isValid(raw))
        }
    }

    @Test
    fun elevenDigitBare84WithNonMobilePrefixStillNormalizesButIsInvalid() {
        val cases = mapOf(
            "84123456789" to "0123456789",
            "84283835426" to "0283835426",
            "84091234567" to "0091234567"
        )
        for ((raw, expected) in cases) {
            assertEquals("raw=$raw", expected, PhoneValidator.normalize(raw))
            assertFalse("raw=$raw", PhoneValidator.isValid(raw))
        }
    }

    @Test
    fun vietnamSpecialNumbersForeignCodesAndNonAsciiDigitsAreRejected() {
        val invalid = listOf(
            "01681234567", "01234567890",
            "02438251234", "02838354266", "+842438251234",
            "18001090", "1900545413", "114", "115",
            "+85591234567", "+8613800138000", "+14155550100",
            "\uFF10\uFF19\uFF11\uFF12\uFF13\uFF14\uFF15\uFF16\uFF17\uFF18",
            "\u0660\u0669\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668"
        )
        for (raw in invalid) {
            assertFalse("raw=$raw", PhoneValidator.isValid(raw))
        }
    }

    @Test
    fun trunkZeroAfterTheCountryCodeIsDroppedOnlyOnce() {
        val cases = mapOf(
            "+84(0)2838354266" to "02838354266",
            "+84 00912345678" to "00912345678",
            "0084 (0) 912 345 678" to "0912345678",
            "008491234567" to "091234567",
            "0084" to "0"
        )
        for ((raw, expected) in cases) {
            assertEquals("raw=$raw", expected, PhoneValidator.normalize(raw))
        }
    }
}
