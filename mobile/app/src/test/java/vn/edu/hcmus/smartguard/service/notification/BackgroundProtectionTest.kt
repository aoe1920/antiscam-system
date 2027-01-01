package vn.edu.hcmus.smartguard.service.notification

import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.device.BackgroundProtectionIntents

class BackgroundProtectionTest {

    @Test
    fun rebindRunsOnlyWhenEnabledAndDisconnected() {
        var calls = 0
        assertFalse(ListenerRebinder.rebindIfNeeded(enabled = false, connected = false) { calls++ })
        assertFalse(ListenerRebinder.rebindIfNeeded(enabled = true, connected = true) { calls++ })
        assertEquals(0, calls)

        assertTrue(ListenerRebinder.rebindIfNeeded(enabled = true, connected = false) { calls++ })
        assertEquals(1, calls)
    }

    @Test
    fun rebindSwallowsExceptionsSafely() {
        val ok = ListenerRebinder.rebindIfNeeded(enabled = true, connected = false) {
            throw SecurityException("blocked")
        }
        assertFalse(ok)
    }

    @Test
    fun pickLaunchableSelectsFirstResolvableCandidateOrFallsBackToAppDetails() {
        val first = Intent("first")
        val second = Intent("second")
        val details = Intent("details")
        val candidates = listOf(first, second, details)

        assertEquals(first, BackgroundProtectionIntents.pickLaunchable(candidates) { it === first })
        assertEquals(second, BackgroundProtectionIntents.pickLaunchable(candidates) { it === second })
        assertEquals(details, BackgroundProtectionIntents.pickLaunchable(candidates) { false })
        assertEquals(details, BackgroundProtectionIntents.pickLaunchable(candidates) { throw RuntimeException("boom") })
    }

    @Test
    fun xiaomiDetectorMatchesXiaomiRedmiAndPoco() {
        assertTrue(BackgroundProtectionIntents.isXiaomiDevice("Xiaomi", "Xiaomi"))
        assertTrue(BackgroundProtectionIntents.isXiaomiDevice("xiaomi", "Redmi"))
        assertTrue(BackgroundProtectionIntents.isXiaomiDevice("Other", "POCO"))
        assertFalse(BackgroundProtectionIntents.isXiaomiDevice("Samsung", "samsung"))
    }
}
