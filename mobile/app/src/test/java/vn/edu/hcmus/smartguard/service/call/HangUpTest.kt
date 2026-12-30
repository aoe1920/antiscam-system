package vn.edu.hcmus.smartguard.service.call

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.alert.AlertAction
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.alert.SosAlertActions
import vn.edu.hcmus.smartguard.alert.actionsOnCard

class HangUpTest {
    private class Line : PhoneLine {
        override var free = true
        override var talking = false
        var ended = 0
        var works = true

        fun rings() {
            free = false
        }

        fun answered() {
            free = false
            talking = true
        }

        fun over() {
            free = true
            talking = false
        }

        override fun end(): Boolean {
            ended += 1
            return works
        }
    }

    private val line = Line()

    private fun offer(turn: CallTurn = CallTurn.begin(line.free), allowed: Boolean = true, sdk: Int = 34) =
        HangUp.offer(turn, line, allowed, sdk)

    @Test
    fun onePressEndsARingingOrAnsweredCall() {
        for (state in listOf(line::rings, line::answered)) {
            line.over()
            line.ended = 0
            val button = offer()!!
            state()
            assertTrue(button.available())
            assertTrue(button.press())
            assertEquals(1, line.ended)
        }
    }

    @Test
    fun theCallIsNeverEndedWithoutAPress() {
        val button = offer()!!
        line.rings()
        repeat(100) { button.available() }
        line.answered()
        repeat(100) { button.available() }
        line.over()
        repeat(100) { button.available() }
        assertEquals(0, line.ended)
    }

    @Test
    fun thereIsNoButtonWhileAnotherCallIsOnTheLine() {
        line.answered()
        assertNull(offer())
        line.talking = false
        assertNull(offer())
        line.over()
        val turn = CallTurn.begin(lineFree = true)
        line.answered()
        assertNull(offer(turn))
    }

    @Test
    fun aNewerCallTakesTheButtonAwayAndAPressEndsNothing() {
        val button = offer()!!
        line.answered()
        assertTrue(button.available())
        CallTurn.begin(line.free)
        assertFalse(button.available())
        assertFalse(button.press())
        assertEquals(0, line.ended)
    }

    @Test
    fun pressingAfterTheCallIsOverOnlyClosesTheCard() {
        val button = offer()!!
        line.rings()
        assertTrue(button.available())
        line.over()
        repeat(CallTurn.QUIET_READS) { button.available() }
        assertFalse(button.available())
        assertTrue(button.press())
        assertEquals(0, line.ended)
        line.works = false
        assertTrue(offer()!!.press())
    }

    @Test
    fun aShortSilenceWhileAnsweringKeepsTheButton() {
        val button = offer()!!
        line.rings()
        assertTrue(button.available())
        line.over()
        assertTrue(button.available())
        line.answered()
        assertTrue(button.available())
        assertTrue(button.available())
    }

    @Test
    fun aCallThatCouldNotBeEndedIsReported() {
        val button = offer()!!
        line.answered()
        line.works = false
        assertFalse(button.press())
    }

    @Test
    fun olderPhonesOrAMissingPermissionShowNoButton() {
        assertNull(offer(sdk = 26))
        assertNull(offer(sdk = 27))
        assertNotNull(offer(sdk = 28))
        assertNull(offer(allowed = false))
    }

    @Test
    fun onlyACallAlertCarriesTheButton() {
        val none = SosAlertActions()
        assertEquals(listOf(AlertAction.HANG_UP), AlertSource.CALL.actionsOnCard(none, canHangUp = true))
        assertEquals(emptyList<AlertAction>(), AlertSource.CALL.actionsOnCard(none, canHangUp = false))
        for (source in AlertSource.entries - AlertSource.CALL) {
            assertEquals("$source", emptyList<AlertAction>(), source.actionsOnCard(none, canHangUp = true))
        }
        assertEquals(
            listOf(AlertAction.CALL_FAMILY),
            AlertSource.FAMILY.actionsOnCard(SosAlertActions(callPhone = "0900000001"), canHangUp = true)
        )
    }
}
