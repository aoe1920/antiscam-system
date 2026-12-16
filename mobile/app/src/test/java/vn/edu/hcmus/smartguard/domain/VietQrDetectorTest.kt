package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VietQrDetectorTest {
    private val sample = "00020101021238570010A00000072701270006970436011312345678901230208QRIBFTTA53037045802VN6304ABCD"

    @Test
    fun detectsNapasVietQr() = assertTrue(VietQrDetector.looksLikeVietQr("  $sample "))

    @Test
    fun rejectsOtherInput() {
        assertFalse(VietQrDetector.looksLikeVietQr("0912345678"))
        assertFalse(VietQrDetector.looksLikeVietQr("https://vcb.com.vn"))
        assertFalse(VietQrDetector.looksLikeVietQr("000201010211" + "5802VN"))
    }
}
