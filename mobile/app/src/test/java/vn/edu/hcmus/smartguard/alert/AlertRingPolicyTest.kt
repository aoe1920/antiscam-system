package vn.edu.hcmus.smartguard.alert

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AlertRingPolicyTest {

    @Test
    fun usesForegroundServiceOnlyForBackgroundRepeatingAlertsWithoutOverlay() {
        assertTrue(AlertRingPolicy.shouldUseForegroundService(canDrawOverlays = false, keepsRinging = true, fromUserTap = false))
        assertFalse(AlertRingPolicy.shouldUseForegroundService(canDrawOverlays = true, keepsRinging = true, fromUserTap = false))
        assertFalse(AlertRingPolicy.shouldUseForegroundService(canDrawOverlays = false, keepsRinging = false, fromUserTap = false))
        assertFalse(AlertRingPolicy.shouldUseForegroundService(canDrawOverlays = false, keepsRinging = true, fromUserTap = true))
    }

    @Test
    fun alarmNotifiesListenerOnceWhenStoppedOrTimedOutOrAnswered() {
        var now = 0L
        var stoppedCalls = 0
        var talking = false
        val scheduled = ArrayDeque<Pair<Long, () -> Unit>>()
        val output = object : AlarmOutput {
            override val talking: Boolean get() = talking
            override fun ring() = Unit
            override fun vibrate(patternMs: LongArray) = Unit
            override fun silence() = Unit
        }
        val alarm = AlertAlarm(output, now = { now }, later = { d, t -> scheduled.addLast(d to t) }) {
            stoppedCalls += 1
        }

        alarm.start(repeat = true)
        alarm.start(repeat = true)
        assertEquals(0, stoppedCalls)

        talking = true
        val (delay, task) = scheduled.removeLast()
        now += delay
        task()
        assertEquals(1, stoppedCalls)

        alarm.stop()
        assertEquals(1, stoppedCalls)
    }
}
