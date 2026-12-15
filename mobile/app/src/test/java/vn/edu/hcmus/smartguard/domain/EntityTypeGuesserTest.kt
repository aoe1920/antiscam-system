package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class EntityTypeGuesserTest {
    @Test
    fun guessesPhone() = assertEquals("phone_number", EntityTypeGuesser.guess("0912 345 678"))

    @Test
    fun guessesBankAccount() = assertEquals("bank_account", EntityTypeGuesser.guess("1234567890123"))

    @Test
    fun guessesDomain() {
        assertEquals("domain", EntityTypeGuesser.guess("https://vcb-xacminh.top/login"))
        assertEquals("domain", EntityTypeGuesser.guess("vcb-xacminh.top"))
    }

    @Test
    fun fallsBackToText() = assertEquals("content_text", EntityTypeGuesser.guess("Bạn đã trúng thưởng, bấm vào link"))
}
