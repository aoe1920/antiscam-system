package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class LookupNumberTest {
    private val official = listOf(
        "19001234", "1900 1234", "1900545413", "1900 545 413", "1900.5454.13", "18001090", "1800-1090", "1800585888",
        "02838354266", "028 3835 4266", "(024) 3825 1234", "+84 24 3825 1234", "02033825123",
        "069123456", "0692345678", "069 234 5678",
        "111", "113", "114", "115"
    )

    @Test
    fun hotlinesLandlinesAndEmergencyNumbersAreLookedUpAsPhones() {
        for (raw in official) assertEquals("raw=$raw", "phone_number", EntityTypeGuesser.guess(raw))
    }

    @Test
    fun familyTabStillAcceptsOnlyMobileNumbers() {
        for (raw in official) assertFalse("raw=$raw", PhoneValidator.isValid(raw))
    }

    @Test
    fun numbersThatOnlyLookSimilarAreNotPhones() {
        val cases = mapOf(
            "1900" to "content_text",
            "190012" to "content_text",
            "190012345" to "bank_account",
            "19001234567" to "bank_account",
            "1900.1234.567.890" to "bank_account",
            "1.900.545.413" to "content_text",
            "0212345678" to "bank_account",
            "020012345678" to "bank_account",
            "112" to "content_text",
            "116" to "content_text",
            "1 1 3" to "content_text"
        )
        for ((raw, expected) in cases) assertEquals("raw=$raw", expected, EntityTypeGuesser.guess(raw))
    }
}
