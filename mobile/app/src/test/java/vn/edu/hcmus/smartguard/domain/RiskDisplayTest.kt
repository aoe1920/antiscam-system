package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class RiskDisplayTest {

    @Test
    fun safeWithoutWhitelistIsShownAsNoRecordInsteadOfAPerfectScore() {
        listOf(null, false).forEach { whitelisted ->
            val shown = RiskDisplay.of("SAFE", 100.0, whitelisted)
            assertEquals(RiskTone.UNKNOWN, shown.tone)
            assertEquals("Chưa có dữ liệu ghi nhận", shown.label)
            assertEquals("–", shown.score)
        }
    }

    @Test
    fun whitelistedSafeShowsItsScore() {
        val shown = RiskDisplay.of("SAFE", 100.0, true)
        assertEquals(RiskTone.SAFE, shown.tone)
        assertEquals("An toàn", shown.label)
        assertEquals("100", shown.score)
    }

    @Test
    fun riskyLevelsKeepScoreAndUseVietnameseLabels() {
        assertEquals("Thận trọng", RiskDisplay.of("CAUTION", 62.5, null).label)
        assertEquals("62,5", RiskDisplay.of("CAUTION", 62.5, null).score)
        assertEquals("Nguy cơ cao", RiskDisplay.of("HIGH_RISK", 30.0, null).label)
        assertEquals("Nguy hiểm", RiskDisplay.of("CRITICAL", 0.0, true).label)
        assertEquals("0", RiskDisplay.of("CRITICAL", 0.0, null).score)
    }

    @Test
    fun offlineVerdictNeverShowsItsPlaceholderScore() {
        val shown = RiskDisplay.of(RiskPolicy.LEVEL_UNVERIFIED, 50.0, null)
        assertEquals(RiskTone.UNKNOWN, shown.tone)
        assertEquals("Chưa xác thực được", shown.label)
        assertEquals("–", shown.score)
    }

    @Test
    fun missingOrUnknownLevelFallsBackToScoreThenToUnknown() {
        assertEquals(RiskTone.CRITICAL, RiskDisplay.of(null, 24.9, null).tone)
        assertEquals(RiskTone.HIGH_RISK, RiskDisplay.of("SOMETHING_NEW", 25.0, null).tone)
        assertEquals("Chưa rõ", RiskDisplay.of(null, null, null).label)
    }

    @Test
    fun aRaisedLevelIsExplainedInsteadOfShowingTheWrongRange() {
        assertEquals("50–79", RiskDisplay.of("CAUTION", 79.0, null).range)
        assertEquals("25–49", RiskDisplay.of("HIGH_RISK", 30.0, null).range)
        assertEquals("0–24", RiskDisplay.of("CRITICAL", 24.0, null).range)
        assertEquals("0–24", RiskDisplay.of("CRITICAL", null, null).range)
        assertEquals("25–49", RiskDisplay.of("HIGH_RISK", 10.0, null).range)
        assertEquals(RiskDisplay.RAISED, RiskDisplay.of("CAUTION", 100.0, null).range)
        assertEquals(RiskDisplay.RAISED, RiskDisplay.of("HIGH_RISK", 60.0, null).range)
        assertEquals(RiskDisplay.RAISED, RiskDisplay.of("CRITICAL", 25.0, null).range)
    }
}
