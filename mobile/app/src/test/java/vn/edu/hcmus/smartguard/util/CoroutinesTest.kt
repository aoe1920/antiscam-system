package vn.edu.hcmus.smartguard.util

import java.io.IOException
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class CoroutinesTest {
    @Test
    fun returnsValuesIncludingNull() {
        assertEquals(1, runSuspendCatching { 1 }.getOrNull())
        val nothing = runSuspendCatching<String?> { null }
        assertTrue(nothing.isSuccess)
        assertNull(nothing.getOrNull())
    }

    @Test
    fun wrapsOrdinaryExceptions() {
        val error = IOException("x")
        assertSame(error, runSuspendCatching { throw error }.exceptionOrNull())
    }

    @Test
    fun rethrowsCancellationAndTimeouts() {
        assertThrows(CancellationException::class.java) { runSuspendCatching { throw CancellationException("stop") } }
        assertThrows(TimeoutCancellationException::class.java) {
            runBlocking { runSuspendCatching { withTimeout(1) { delay(5_000) } } }
        }
    }

    @Test
    fun doesNotHideFatalErrors() {
        assertThrows(StackOverflowError::class.java) { runSuspendCatching { throw StackOverflowError() } }
    }
}
