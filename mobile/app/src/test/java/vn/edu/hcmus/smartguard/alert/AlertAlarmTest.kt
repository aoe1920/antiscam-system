package vn.edu.hcmus.smartguard.alert

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AlertAlarmTest {
    private class Phone : AlarmOutput {
        override var talking = false
        var rings = 0
        val vibrations = mutableListOf<Long>()
        var on = false
        var vibratorBroken = false

        override fun ring() {
            rings += 1
            on = true
        }

        override fun vibrate(patternMs: LongArray) {
            if (vibratorBroken) error("no vibrator")
            vibrations += patternMs.sum()
            on = true
        }

        override fun silence() {
            on = false
        }
    }

    private var clock = 1_000L
    private val tasks = mutableListOf<Pair<Long, () -> Unit>>()
    private val phone = Phone()
    private val alarm = AlertAlarm(
        output = phone,
        now = { clock },
        later = { delayMs, task -> tasks += clock + delayMs to task }
    )

    private fun pass(ms: Long) {
        val until = clock + ms
        while (true) {
            val next = tasks.filter { it.first <= until }.minByOrNull { it.first } ?: break
            tasks.remove(next)
            clock = next.first
            next.second()
        }
        clock = until
    }

    @Test
    fun aCallOrAFamilyAlertKeepsRingingForThirtySeconds() {
        alarm.start(repeat = AlertSource.CALL.keepsRinging)
        pass(AlertAlarm.MAX_MS - 1)
        assertTrue(phone.on)
        assertEquals(20, phone.rings)
        assertEquals(listOf(AlertAlarm.MAX_MS), phone.vibrations)
        pass(1)
        assertFalse(phone.on)
        pass(60_000)
        assertEquals(20, phone.rings)
        assertTrue(AlertSource.FAMILY.keepsRinging)
    }

    @Test
    fun closingTheAlertStopsItAtOnce() {
        alarm.start(repeat = true)
        pass(5_000)
        alarm.stop()
        assertFalse(phone.on)
        val rings = phone.rings
        pass(60_000)
        assertEquals(rings, phone.rings)
        assertFalse(phone.on)
    }

    @Test
    fun answeringTheCallStopsItWithinTwoSeconds() {
        alarm.start(repeat = true)
        pass(4_200)
        phone.talking = true
        pass(2_000)
        assertFalse(phone.on)
        val rings = phone.rings
        phone.talking = false
        pass(60_000)
        assertEquals(rings, phone.rings)
    }

    @Test
    fun aNewAlertReplacesTheOldAlarmAndItsDeadline() {
        alarm.start(repeat = true)
        pass(20_000)
        val before = phone.rings
        alarm.start(repeat = true)
        pass(3_000)
        assertEquals(before + 3, phone.rings)
        pass(AlertAlarm.MAX_MS - 3_001)
        assertTrue(phone.on)
        pass(1)
        assertFalse(phone.on)
    }

    @Test
    fun aMessageRingsAndVibratesOnce() {
        for (source in listOf(AlertSource.MESSAGE, AlertSource.EMAIL)) assertFalse("$source", source.keepsRinging)
        alarm.start(repeat = AlertSource.MESSAGE.keepsRinging)
        assertTrue(phone.on)
        pass(60_000)
        assertEquals(1, phone.rings)
        assertEquals(listOf(1_000L), phone.vibrations)
        assertFalse(phone.on)
    }

    @Test
    fun theEndOfAMessageAlarmDoesNotCutOffANewerCallAlarm() {
        alarm.start(repeat = false)
        pass(300)
        alarm.start(repeat = true)
        pass(10_000)
        assertTrue(phone.on)
    }

    @Test
    fun duringAConversationThePhoneOnlyVibratesOnce() {
        phone.talking = true
        alarm.start(repeat = true)
        pass(60_000)
        assertEquals(0, phone.rings)
        assertEquals(listOf(1_000L), phone.vibrations)
        assertFalse(phone.on)
    }

    @Test
    fun aPhoneThatCannotVibrateStillRings() {
        phone.vibratorBroken = true
        alarm.start(repeat = true)
        pass(3_000)
        assertEquals(3, phone.rings)
    }
}
