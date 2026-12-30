package vn.edu.hcmus.smartguard.ui.home

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PermissionStateTest {
    private val allOn = PermissionState(
        callScreeningSupported = true,
        callScreening = true,
        notificationListener = true,
        overlay = true,
        notifications = true,
        location = true,
        contacts = true,
        hangUp = true
    )

    @Test
    fun everyLayerIsCounted() {
        assertEquals(List(6) { true }, allOn.layers)
        assertEquals(4, allOn.copy(callScreeningSupported = false, callScreening = false).layers.size)
    }

    @Test
    fun aMissingLocationDoesNotMakeNotificationsLookOff() {
        for (state in listOf(allOn.copy(location = false), allOn.copy(contacts = false), allOn.copy(location = false, contacts = false))) {
            assertEquals(listOf(true, true, true, true, true, false), state.layers)
        }
        assertEquals(listOf(true, true, true, true, false, true), allOn.copy(notifications = false).layers)
    }

    @Test
    fun theHangUpButtonIsOptional() {
        assertFalse(allOn.copy(hangUp = false).layers.all { it })
        assertTrue(PermissionChecker.coreReady(allOn.copy(hangUp = false)))
    }

    private fun refused(missing: Boolean = true, before: Boolean = false, now: Boolean = false, ms: Long = 80) =
        PermissionChecker.androidRefusedToAsk(missing, before, now, ms)

    @Test
    fun settingsOpenOnlyWhenAndroidNoLongerAsks() {
        assertTrue(refused())
        assertFalse(refused(missing = false))
        assertFalse(refused(now = true))
        assertFalse(refused(before = true))
    }

    @Test
    fun closingTheQuestionWithBackDoesNotOpenSettings() {
        assertTrue(refused(ms = PermissionChecker.FASTEST_HUMAN_ANSWER_MS - 1))
        assertFalse(refused(ms = PermissionChecker.FASTEST_HUMAN_ANSWER_MS))
        assertFalse(refused(ms = 5_000))
    }
}
