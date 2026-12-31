package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class AlertTextTest {
    @Test
    fun theScoreLooksTheSameAsOnTheResultCard() {
        for ((score, text) in mapOf(5.0 to "5", 0.0 to "0", 24.9 to "24,9", 15.04 to "15", 100.0 to "100")) {
            assertEquals(text, RiskDisplay.formatScore(score))
            assertEquals("0900 000 001, $text trên 100 điểm. Lý do", AlertText.details(RedAlert("0900000001", score, "Lý do")))
        }
    }

    @Test
    fun anSosWithoutAnEntityHasNoScoreInTheNotice() {
        assertEquals("Mẹ vừa bấm SOS.", AlertText.details(RedAlert(null, 10.0, "Mẹ vừa bấm SOS.")))
    }

    @Test
    fun aLongLinkIsCutSoTheCloseButtonStaysOnScreen() {
        assertEquals("a".repeat(80), AlertText.entity(" " + "a".repeat(80)))
        assertEquals("a".repeat(79) + "…", AlertText.entity("a".repeat(2_000)))
        assertEquals("a".repeat(79) + "…", RedAlert("a".repeat(2_000), 5.0, "", "domain").label)
    }

    @Test
    fun onlyPhoneNumbersAreGroupedLikePhoneNumbers() {
        assertEquals("0977 000 111", RedAlert("0977000111", 15.0, "").label)
        assertEquals("0977000111", RedAlert("0977000111", 15.0, "", "bank_account").label)
        assertEquals("http://vietcombank-nhanqua.top", RedAlert("http://vietcombank-nhanqua.top", 5.0, "").label)
    }

    @Test
    fun aFamilyAlertWithoutATypeStillKnowsWhatItIsAbout() {
        assertEquals("phone_number", RedAlert("0977000111", 15.0, "").entityType)
        assertEquals("domain", RedAlert("http://a.top", 15.0, "").entityType)
    }
}
