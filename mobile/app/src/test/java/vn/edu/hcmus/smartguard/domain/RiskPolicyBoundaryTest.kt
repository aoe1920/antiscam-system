package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class RiskPolicyBoundaryTest {
    @Test
    fun levelChangesExactlyAtEachThreshold() {
        val cases = listOf(
            100.1 to "SAFE", 100.0 to "SAFE", 80.1 to "SAFE", 80.0 to "SAFE",
            Math.nextDown(80.0) to "CAUTION", 79.9 to "CAUTION", 50.1 to "CAUTION", 50.0 to "CAUTION",
            Math.nextDown(50.0) to "HIGH_RISK", 49.9 to "HIGH_RISK", 25.1 to "HIGH_RISK", 25.0 to "HIGH_RISK",
            Math.nextDown(25.0) to "CRITICAL", 24.9 to "CRITICAL", 0.1 to "CRITICAL", 0.0 to "CRITICAL", -0.1 to "CRITICAL"
        )
        for ((score, expected) in cases) assertEquals("score=$score", expected, RiskPolicy.levelForScore(score))
    }

    @Test
    fun dangerousForEveryCombinationOfLevelScoreAndSosFlag() {
        val levels = listOf(null, "", "SAFE", "CAUTION", "HIGH_RISK", "CRITICAL", "UNVERIFIED_OFFLINE", "UNKNOWN")
        val lowScores = listOf(-1.0, 0.0, 24.9, Math.nextDown(25.0))
        val otherScores = listOf(null, 25.0, Math.nextUp(25.0), 25.1, 50.0, 100.0)
        for (level in levels) for (score in lowScores + otherScores) for (sos in listOf(null, false, true)) {
            val expected = level == "CRITICAL" || score in lowScores || sos == true
            assertEquals("level=$level score=$score sos=$sos", expected, RiskPolicy.isDangerous(level, score, sos))
        }
    }

    @Test
    fun levelAndDangerAgreeForEveryTenthOfAPoint() {
        for (tenths in 0..1000) {
            val score = tenths / 10.0
            val level = RiskPolicy.levelForScore(score)
            assertEquals("score=$score", tenths < 250, level == "CRITICAL")
            assertEquals("score=$score", tenths < 250, RiskPolicy.isDangerous(level, score, false))
        }
    }

    @Test
    fun onlyTheExactOfflineLevelIsUnverified() {
        for (level in listOf("", "SAFE", "CAUTION", "HIGH_RISK", "CRITICAL", "UNVERIFIED", "UNVERIFIED_OFFLINE ", "unverified_offline")) {
            assertFalse("level=$level", RiskPolicy.isUnverified(level))
        }
    }

    @Test
    fun nonFiniteScoresFailSafeInLevelClassification() {
        val cases = listOf(
            Double.NaN to "CRITICAL",
            Double.NEGATIVE_INFINITY to "CRITICAL",
            -0.0 to "CRITICAL",
            Double.POSITIVE_INFINITY to "SAFE"
        )
        for ((score, expected) in cases) {
            assertEquals("score=$score", expected, RiskPolicy.levelForScore(score))
        }
    }
}
