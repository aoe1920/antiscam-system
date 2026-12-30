package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReportedMessagesTest {
    private class Memory(var keys: List<String> = emptyList()) : ReportedStorage {
        override fun read(): List<String> = keys
        override fun write(keys: List<String>) {
            this.keys = keys
        }
    }

    private val link = "https://vcb-xacminh.top/login"
    private val at = 1_798_327_251_985L
    private val memory = Memory()
    private val reported = ReportedMessages(memory)

    @Test
    fun aReportedMessageIsStillKnownAfterARestart() {
        reported.add(listOf(link, "0900000001"), at)
        val afterRestart = ReportedMessages(memory)
        assertTrue(afterRestart.contains(link, at))
        assertTrue(afterRestart.contains("0900000001", at))
        assertFalse(afterRestart.contains("0900000002", at))
    }

    @Test
    fun theSameLinkSentAtAnotherTimeIsAnotherMessage() {
        reported.add(listOf(link), at)
        for (other in listOf(at - 1, at + 1)) assertFalse("$other", reported.contains(link, other))
    }

    @Test
    fun aMessageWithoutATimeIsNeverRemembered() {
        for (unknown in listOf(0L, -1L, Long.MIN_VALUE)) {
            reported.add(listOf(link), unknown)
            assertFalse("$unknown", reported.contains(link, unknown))
        }
        assertEquals(emptyList<String>(), memory.keys)
    }

    @Test
    fun onlyAFingerprintIsKept() {
        reported.add(listOf(link, "0900000001"), at)
        assertEquals(2, memory.keys.size)
        for (key in memory.keys) assertTrue(key, Regex("[0-9a-f]{64}").matches(key))
    }

    @Test
    fun theOldestMessageIsForgottenOnceTheListIsFull() {
        for (i in 1L..ReportedMessages.MAX) reported.add(listOf(link), i)
        assertEquals(ReportedMessages.MAX, memory.keys.size)
        assertTrue(reported.contains(link, 1L))

        reported.add(listOf(link), ReportedMessages.MAX + 1L)
        assertEquals(ReportedMessages.MAX, memory.keys.size)
        assertFalse(reported.contains(link, 1L))
        assertTrue(reported.contains(link, 2L))
        assertTrue(reported.contains(link, ReportedMessages.MAX + 1L))
    }

    @Test
    fun reportingTheSameMessageAgainDoesNotPushOthersOut() {
        repeat(ReportedMessages.MAX + 5) { reported.add(listOf(link), at) }
        assertEquals(1, memory.keys.size)
    }
}
