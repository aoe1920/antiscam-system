package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class EntityTypeGuesserBoundaryTest {
    private fun assertAll(expected: String, inputs: List<String>) {
        for (raw in inputs) assertEquals("raw='$raw'", expected, EntityTypeGuesser.guess(raw))
    }

    @Test
    fun digitCountDecidesBankAccount() {
        for (length in 1..20) {
            val expected = when (length) {
                3 -> "phone_number"
                in 8..16 -> "bank_account"
                else -> "content_text"
            }
            assertEquals("length=$length", expected, EntityTypeGuesser.guess("1".repeat(length)))
        }
    }

    @Test
    fun tenDigitsArePhoneOnlyWithAMobilePrefix() {
        assertAll("phone_number", listOf("0912345678", "0312345678", "84912345678", "+84912345678", "0912.345.678", " 0912-345-678 "))
        assertAll("bank_account", listOf("0212345678", "1912345678", "091234567", "09123456789"))
    }

    @Test
    fun hostNeedsAtLeastOneDotWithTextOnBothSides() {
        assertAll("domain", listOf("a.b", "vcb.top", "a.b.c", "vcb-xacminh.com.vn", "VCB.TOP", "vcb.top/", "vcb.top/a?b=1", "xn--vcb-abc.top", "vcb247.top?id=1", "vcb247.top:8080", "vcb247.top:8080/login", "vcb247.top#login"))
        assertAll("content_text", listOf("vcb", ".top", "vcb.", "vcb..top", ".", "/", "vcb,top", "vcb_top", "vcb.top:", "vcb.top:a", "vcb.top:80a", "103.221.222.30?a", "103.221.222.30:80/a"))
    }

    @Test
    fun schemeAndWwwNeedSomethingAfterThem() {
        assertAll("domain", listOf("http://a", "https://a", "https://a.b/c", "www.a", "www.vcb.top:8080", "www.vcb.top?id=1", "www.ngânhàng.vn"))
        assertAll("content_text", listOf("http://", "https://", "www.", "www", "ftp://a.b"))
    }

    @Test
    fun spacesOnlyMatterInTheMiddle() {
        assertAll("domain", listOf(" vcb.top ", "\nhttps://vcb.top\t"))
        assertAll("bank_account", listOf(" 1234567890123 "))
        assertAll("content_text", listOf("vcb .top", "https://vcb.top xem", "xem https://vcb.top"))
    }

    @Test
    fun everythingElseIsFreeText() {
        assertAll("content_text", listOf("", " ", "Bạn trúng thưởng", "a@b.com", "12345678a", "12345678 90a", "-12345678"))
    }

    @Test
    fun dottedNumbersAreNotDomains() {
        assertAll("content_text", listOf("1.000.000"))
        assertAll("bank_account", listOf("1900.1234.567.890", "1900 1234 567 890"))
    }

    @Test
    fun schemeIsCaseInsensitive() = assertAll("domain", listOf("Https://vcb.top", "HTTPS://VCB.TOP/LOGIN"))

    @Test
    fun domainsWithDigitsAndSubdomainHyphensAreRecognized() {
        assertAll(
            "domain",
            listOf("vcb247.top", "bidv24h.vn", "login.vcb-xacminh.top", "portal.vcb247.top", "m.bidv-24h.com.vn")
        )
    }

    @Test
    fun wwwPrefixWithoutDotIsNotADomain() {
        assertAll("content_text", listOf("www-bank", "www123", "wwwa"))
    }

    @Test
    fun amountsDatesAndBareIpAddressesAreFreeText() {
        assertAll(
            "content_text",
            listOf("50.000.000", "150.000.000", "150 000 000", "22-12-2026", "22.12.2026", "103.221.222.30", "103.221.222.130", "1.900.5454")
        )
        assertAll("phone_number", listOf("1900.5454.13", "1900545413", "1800 1234"))
    }

    @Test
    fun ipAddressIsStillALinkWhenItHasASchemeOrWww() {
        assertAll("domain", listOf("http://103.221.222.30", "http://103.221.222.30/vcb.apk", "HTTP://1.2.3.4:8080/a"))
    }

    @Test
    fun oneLetterIsEnoughToTellAHostFromANumber() {
        assertAll("domain", listOf("1900.1234.567.89a", "1.1.1.1.com", "24h.vn"))
        assertAll("content_text", listOf("1900.1234/a"))
    }
}
