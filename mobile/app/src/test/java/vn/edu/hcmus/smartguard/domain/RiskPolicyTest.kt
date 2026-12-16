package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RiskPolicyTest {
    @Test
    fun dangerousWhenCriticalLowScoreOrSos() {
        assertTrue(RiskPolicy.isDangerous("CRITICAL", 60.0, false))
        assertTrue(RiskPolicy.isDangerous("HIGH_RISK", 24.9, false))
        assertTrue(RiskPolicy.isDangerous("SAFE", 90.0, true))
    }

    @Test
    fun notDangerousOtherwise() {
        assertFalse(RiskPolicy.isDangerous("HIGH_RISK", 25.0, false))
        assertFalse(RiskPolicy.isDangerous("UNVERIFIED_OFFLINE", 50.0, false))
        assertFalse(RiskPolicy.isDangerous(null, null, null))
    }

    @Test
    fun unverifiedOnlyForOfflineLevel() {
        assertTrue(RiskPolicy.isUnverified(RiskPolicy.LEVEL_UNVERIFIED))
        assertFalse(RiskPolicy.isUnverified("SAFE"))
        assertFalse(RiskPolicy.isUnverified(null))
    }

    @Test
    fun levelsMatchBackendThresholds() {
        assertEquals("SAFE", RiskPolicy.levelForScore(80.0))
        assertEquals("CAUTION", RiskPolicy.levelForScore(55.0))
        assertEquals("HIGH_RISK", RiskPolicy.levelForScore(25.0))
        assertEquals("CRITICAL", RiskPolicy.levelForScore(5.0))
    }
}
