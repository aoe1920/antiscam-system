package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BareUrlExtractionTest {
    private fun urls(text: String) = EntityExtractor.extractIdentifiersOnly(text).filter { it.first == "domain" }.map { it.second }
    private fun accounts(text: String) = EntityExtractor.extractIdentifiersOnly(text).filter { it.first == "bank_account" }.map { it.second }

    @Test
    fun detectsBareScamLinksAndShortLinks() {
        assertEquals(listOf("vietcombank-xacminh.top/login"), urls("Kiem tra vietcombank-xacminh.top/login ngay"))
        assertEquals(listOf("www.vcb-247.xyz?id=1"), urls("Vao www.vcb-247.xyz?id=1"))
        assertEquals(listOf("vietcombank.top"), urls("Dang nhap vietcombank.top de nhan qua"))
        assertEquals(listOf("bit.ly/abc123"), urls("Xem bit.ly/abc123"))
        assertEquals(listOf("goo.gl/xyz12"), urls("Bam goo.gl/xyz12"))
        assertEquals(listOf("example.page/promo"), urls("Mo example.page/promo"))
    }

    @Test
    fun ignoresOrdinaryWordsTimesPricesFilesVersionsAndEmails() {
        val harmless = listOf(
            "Hen luc 10.30 nhe",
            "Gia chi 3.5tr",
            "Tai lieu v.v o TP.HCM",
            "Gui file report.docx va anh.jpg, hoa don.pdf, nen.zip",
            "Cap nhat v1.0.3",
            "Lien he user@vietcombank.top hoac support@example.com",
            "Hop xong.top nhat lop",
            "Shop minh o quan.shop nhe"
        )
        for (text in harmless) {
            assertEquals("text=$text", emptyList<String>(), urls(text))
        }
    }

    @Test
    fun deduplicatesSchemeAndCaseAndCapsBareLinksAtTen() {
        val dedup = urls("HTTPS://VCB.TOP/login http://vcb.top/login vcb.top/login")
        assertEquals(1, dedup.size)

        val twelveBare = (1..12).joinToString(" ") { "site$it.xyz/a" }
        assertEquals(10, urls(twelveBare).size)
        val withHttp = "https://safe1.example/a " + twelveBare
        assertEquals(11, urls(withHttp).size)
    }

    @Test
    fun digitsInsideBareLinkPathAreNotBankAccounts() {
        assertEquals(emptyList<String>(), accounts("Chuyen khoan xem tai vietcombank.top/1234567890123"))
        assertEquals(listOf("9876543210"), accounts("Chuyen vao STK 9876 5432 10 MBBank"))
    }

    @Test(timeout = 5_000)
    fun hundredThousandDotsDoNotHang() {
        assertTrue(EntityExtractor.extractIdentifiersOnly("a.".repeat(50_000)).isEmpty())
    }
}
