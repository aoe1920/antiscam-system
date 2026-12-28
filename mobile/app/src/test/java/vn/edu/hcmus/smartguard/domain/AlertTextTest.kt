package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class AlertTextTest {
    @Test
    fun theScoreLooksTheSameAsOnTheResultCard() {
        for ((score, text) in mapOf(5.0 to "5", 0.0 to "0", 24.9 to "24,9", 15.04 to "15", 100.0 to "100")) {
            assertEquals(text, RiskDisplay.formatScore(score))
            assertEquals("Cảnh báo đỏ: 0900000001, $text trên 100 điểm. Lý do", AlertText.banner("0900000001", score, "Lý do"))
        }
    }

    @Test
    fun anSosWithoutAnEntityHasNoScoreInTheBanner() {
        assertEquals("SOS khẩn cấp: Mẹ vừa bấm SOS.", AlertText.banner(null, 10.0, "Mẹ vừa bấm SOS."))
    }

    @Test
    fun aLongLinkIsCutSoTheCloseButtonStaysOnScreen() {
        assertEquals("a".repeat(80), AlertText.entity(" " + "a".repeat(80)))
        assertEquals("a".repeat(79) + "…", AlertText.entity("a".repeat(2_000)))
    }
}
