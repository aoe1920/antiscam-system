package vn.edu.hcmus.smartguard.service.notification

import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.ReportedMessages
import vn.edu.hcmus.smartguard.domain.ReportedStorage

class MessageGuardDedupTest {
    private class MemoryStorage : ReportedStorage {
        var keys = emptyList<String>()
        override fun read(): List<String> = keys
        override fun write(keys: List<String>) { this.keys = keys }
    }

    @Test
    fun bundledNotificationDoesNotRepeatOldLineEvenAfterRestartAndStillReportsNewEntity() = runBlocking {
        val storage = MemoryStorage()
        var clock = 1_000_000L
        val alerts = mutableListOf<String>()
        val sos = mutableListOf<String>()
        fun makeGuard() = MessageGuard(
            sosScope = CoroutineScope(Dispatchers.Unconfined),
            isInContacts = { false },
            lookup = { type, value -> VerificationDto(type, value, 10.0, "CRITICAL", true, 1, "scam") },
            showAlert = { _, value, _ -> alerts += value },
            sendSos = { value, _ -> sos += value; true },
            reported = ReportedMessages(storage),
            now = { clock }
        )

        val g1 = makeGuard()
        g1.handle(AlertSource.MESSAGE, "Chuyen vao STK 190000012345", 100_000L)
        assertEquals(listOf("190000012345"), sos)
        assertTrue(storage.keys.all { Regex("[0-9a-f]{64}").matches(it) })
        assertFalse(storage.keys.any { it.contains("190000012345") || it.contains("Chuyen") })

        // 10 min later chat app bundles old line + "Alo"
        clock += 10 * 60 * 1000L
        g1.handle(AlertSource.MESSAGE, "Chuyen vao STK 190000012345\nAlo", 200_000L)
        assertEquals(listOf("190000012345"), sos)
        assertEquals(listOf("190000012345"), alerts)

        // Restart 2 hours later, still bundled -> skipped; new scam phone in same bundle -> reported
        clock += 2 * 60 * 60 * 1000L
        val g2 = makeGuard()
        g2.handle(AlertSource.MESSAGE, "Chuyen vao STK 190000012345\nAlo\nGoi 0900000999", 300_000L)
        assertEquals(listOf("190000012345", "0900000999"), sos)
    }

    @Test
    fun failedFirstSosDoesNotLockOutFiveMinuteWindowAndRetriesInBackground() = runBlocking {
        val storage = MemoryStorage()
        var clock = 1_000_000L
        val attempts = mutableListOf<String>()
        val alerts = mutableListOf<String>()
        var fail = true
        val guard = MessageGuard(
            sosScope = CoroutineScope(Dispatchers.Unconfined),
            isInContacts = { false },
            lookup = { type, value -> VerificationDto(type, value, 10.0, "CRITICAL", true, 1, "scam") },
            showAlert = { _, value, _ -> alerts += value },
            sendSos = { value, _ ->
                attempts += value
                if (fail) throw IOException("429 or offline")
                true
            },
            reported = ReportedMessages(storage),
            now = { clock }
        )

        guard.handle(AlertSource.MESSAGE, "Goi 0900000555", 10_000L)
        assertEquals(listOf("0900000555"), alerts)
        assertEquals(1, attempts.size)

        // Only 15 seconds later: must retry instead of blocking 5 minutes
        clock += 15_000L
        fail = false
        guard.handle(AlertSource.MESSAGE, "Goi 0900000555", 25_000L)
        assertEquals(2, attempts.size)

        // Background retry test when retryDelaysMs is configured
        var retryCalls = 0
        val guardWithRetry = MessageGuard(
            sosScope = CoroutineScope(Dispatchers.Unconfined),
            isInContacts = { false },
            lookup = { type, value -> VerificationDto(type, value, 10.0, "CRITICAL", true, 1, "scam") },
            showAlert = { _, _, _ -> },
            sendSos = { _, _ -> retryCalls += 1; retryCalls >= 2 },
            reported = ReportedMessages(MemoryStorage()),
            now = { clock },
            retryDelaysMs = listOf(10L, 20L),
            delayFn = { }
        )
        guardWithRetry.handle(AlertSource.MESSAGE, "Goi 0900000666", 30_000L)
        assertEquals(2, retryCalls)
    }
}
