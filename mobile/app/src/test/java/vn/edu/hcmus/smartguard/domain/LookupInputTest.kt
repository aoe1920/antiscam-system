package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.domain.LookupRequest.Entity
import vn.edu.hcmus.smartguard.domain.LookupRequest.Invalid
import vn.edu.hcmus.smartguard.domain.LookupRequest.VietQr

class LookupInputTest {
    private val vietQr = "00020101021238570010A00000072701270006970436011312345678901230208QRIBFTTA53037045802VN6304ABCD"

    @Test
    fun aScannedQrIsRoutedByWhatItContains() {
        assertEquals(VietQr(vietQr), LookupInput.resolve(LookupMode.QR, " $vietQr "))
        val cases = mapOf(
            "https://vcb-xacminh.top/login" to "domain",
            "HTTPS://VCB-XACMINH.TOP" to "domain",
            "vcb-xacminh.top" to "domain",
            "0912345678" to "phone_number",
            "1234567890123" to "bank_account",
            "Chuyển cọc giữ phòng ngay" to "content_text",
            "00020101021126200016A00000067701011153037045802VN63041234" to "content_text"
        )
        for ((raw, type) in cases) assertEquals("raw=$raw", Entity(type, raw), LookupInput.resolve(LookupMode.QR, raw))
    }

    @Test
    fun pastedContentIsRecognizedWithoutChoosingAType() {
        val cases = mapOf(
            "0912 345 678" to "phone_number",
            "1900545413" to "phone_number",
            "1234567890123" to "bank_account",
            "https://a.top" to "domain",
            "Bạn đã trúng thưởng" to "content_text"
        )
        for ((raw, type) in cases) assertEquals("raw=$raw", Entity(type, raw), LookupInput.resolve(LookupMode.TEXT, raw))
        assertEquals(VietQr(vietQr), LookupInput.resolve(LookupMode.TEXT, vietQr))
    }

    @Test
    fun choosingATypeOverridesTheGuess() {
        assertEquals(Entity("bank_account", "0912345678"), LookupInput.resolve(LookupMode.BANK, "0912 345 678"))
        assertEquals(Entity("bank_account", "19001234"), LookupInput.resolve(LookupMode.BANK, "1900-1234"))
        assertEquals(Entity("phone_number", "19001234"), LookupInput.resolve(LookupMode.PHONE, "1900 1234"))
        assertEquals(Entity("phone_number", "0912345678"), LookupInput.resolve(LookupMode.PHONE, "+84 912 345 678"))
    }

    @Test
    fun accountLengthLimitsMatchTheWeb() {
        for (length in 1..25) {
            val valid = LookupInput.resolve(LookupMode.BANK, "1".repeat(length)) is Entity
            assertEquals("length=$length", length in 6..19, valid)
        }
    }

    @Test
    fun wrongInputGetsAMessageInsteadOfARequest() {
        for (mode in LookupMode.entries) for (blank in listOf("", "  ", "\n")) {
            assertTrue("mode=$mode", LookupInput.resolve(mode, blank) is Invalid)
        }
        for (raw in listOf("091234567", "abc", "1900", "12345678901")) {
            assertTrue("phone=$raw", LookupInput.resolve(LookupMode.PHONE, raw) is Invalid)
        }
        assertTrue(LookupInput.resolve(LookupMode.BANK, "12345678a") is Invalid)
        assertTrue(LookupInput.resolve(LookupMode.TEXT, "a".repeat(5_000)) is Entity)
        assertTrue(LookupInput.resolve(LookupMode.TEXT, "a".repeat(5_001)) is Invalid)
    }
}
