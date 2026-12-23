package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VietQrDetectorBoundaryTest {
    private val prefix = "000201"
    private val aid = "A000000727"

    @Test
    fun shortestAcceptedValueIsPrefixPlusAid() {
        assertTrue(VietQrDetector.looksLikeVietQr(prefix + aid))
        assertFalse(VietQrDetector.looksLikeVietQr(prefix))
        assertFalse(VietQrDetector.looksLikeVietQr(aid))
        assertFalse(VietQrDetector.looksLikeVietQr(""))
        assertFalse(VietQrDetector.looksLikeVietQr("  \n"))
    }

    @Test
    fun removingAnySingleCharacterRejectsTheValue() {
        val value = prefix + aid
        for (i in value.indices) {
            val broken = value.removeRange(i, i + 1)
            assertFalse("removed index $i -> $broken", VietQrDetector.looksLikeVietQr(broken))
        }
    }

    @Test
    fun changingAnySingleDigitRejectsTheValue() {
        val value = prefix + aid
        for (i in value.indices) {
            val changed = value.replaceRange(i, i + 1, "9")
            assertFalse("changed index $i -> $changed", VietQrDetector.looksLikeVietQr(changed))
        }
    }

    @Test
    fun prefixMustComeFirstAndAidMayBeAnywhereAfter() {
        assertFalse(VietQrDetector.looksLikeVietQr(aid + prefix))
        assertFalse(VietQrDetector.looksLikeVietQr("x$prefix$aid"))
        assertTrue(VietQrDetector.looksLikeVietQr(prefix + "0".repeat(5_000) + aid))
    }

    @Test
    fun aidIgnoresLetterCaseAndOuterWhitespace() {
        assertTrue(VietQrDetector.looksLikeVietQr("\n\t $prefix${aid.lowercase()} \r\n"))
    }

    @Test
    fun otherNapasLikeAidsAreRejected() {
        for (other in listOf("A000000726", "A000000728", "A00000072 7", "D156000001")) {
            assertFalse("aid=$other", VietQrDetector.looksLikeVietQr(prefix + other))
        }
    }

    @Test
    fun staticAndDynamicVietQrMatchWhileNonNapasEmvQrIsRejected() {
        val valid = listOf(
            "00020101021138540010A00000072701240006970436011012345678900208QRIBFTTA53037045802VN63041234",
            "00020101021238540010a00000072701240006970436011012345678900208QRIBFTTA53037045802VN63045678"
        )
        for (qr in valid) {
            assertTrue("qr=$qr", VietQrDetector.looksLikeVietQr(qr))
        }
        val invalid = listOf(
            "00020101021126200016A00000067701011153037045802VN63041234",
            "https://me.momo.vn/0900000001"
        )
        for (qr in invalid) {
            assertFalse("qr=$qr", VietQrDetector.looksLikeVietQr(qr))
        }
    }
}
