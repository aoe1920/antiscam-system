package vn.edu.hcmus.smartguard.data.local

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test

class LocalOfflineBlacklistTest {
    @After
    fun reset() {
        LocalOfflineBlacklist.setNumbers(emptyList())
    }

    @Test
    fun emptyListReturnsUnverifiedOffline() {
        val v = LocalOfflineBlacklist.checkOffline("0900000001")
        assertEquals("UNVERIFIED_OFFLINE", v.risk_level)
    }

    @Test
    fun listedNumberIsCriticalAfterNormalization() {
        LocalOfflineBlacklist.setNumbers(listOf("+84900000001"))
        val v = LocalOfflineBlacklist.checkOffline("0900000001")
        assertEquals("CRITICAL", v.risk_level)
        assertEquals(true, v.trigger_sos)
        assertEquals("CRITICAL", LocalOfflineBlacklist.checkOffline("+84900000001").risk_level)
    }
}
