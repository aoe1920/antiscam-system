package vn.edu.hcmus.smartguard.service.call

import java.io.IOException
import java.util.Collections
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.job
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

class IncomingCallGuardTest {
    private val scam = "0900000001"
    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val recordUncaught = CoroutineExceptionHandler { _, error -> uncaught += error }
    private val appScope = newScope()
    private val events: MutableList<String> = Collections.synchronizedList(mutableListOf())

    private var inContacts: (String) -> Boolean = { false }
    private var lookup: suspend (String) -> VerificationDto = { critical(it) }
    private var offline: (String) -> VerificationDto = { safe(it) }
    private var showAlert: (String, VerificationDto) -> Unit = { _, _ -> }
    private var sendSos: suspend (String, VerificationDto) -> Unit = { _, _ -> }
    private var timeoutMs = 2_000L

    private fun newScope() = CoroutineScope(SupervisorJob() + Dispatchers.Default + recordUncaught)

    private fun dto(number: String, score: Double, level: String, sos: Boolean) =
        VerificationDto("phone_number", number, score, level, sos, 0, "m")

    private fun critical(number: String) = dto(number, 15.0, "CRITICAL", true)
    private fun safe(number: String) = dto(number, 100.0, "SAFE", false)

    private fun guard() = IncomingCallGuard(
        sosScope = appScope,
        isInContacts = { events += "contacts:$it"; inContacts(it) },
        lookup = { events += "lookup:$it"; lookup(it) },
        offline = { events += "offline:$it"; offline(it) },
        showAlert = { n, v -> events += "alert:$n"; showAlert(n, v) },
        sendSos = { n, v -> events += "sos:$n:${v.credit_score}"; sendSos(n, v) },
        timeoutMs = timeoutMs,
        onChecked = { events += "checked:${it.risk_level}" }
    )

    private fun count(prefix: String) = synchronized(events) { events.count { it.startsWith(prefix) } }

    private suspend fun settle() = withTimeout(5_000) {
        appScope.coroutineContext.job.children.toList().joinAll()
    }

    private fun call(number: String, destroyOnRespond: Boolean = true, guard: IncomingCallGuard = guard()) = runBlocking {
        val serviceScope = newScope()
        val job = serviceScope.launch {
            guard.handle(number) {
                events += "respond"
                if (destroyOnRespond) serviceScope.cancel()
            }
        }
        withTimeout(5_000) { job.join() }
        settle()
        serviceScope.cancel()
    }

    @After
    fun nothingMayCrashTheApp() {
        appScope.cancel()
        assertEquals(emptyList<Throwable>(), uncaught.toList())
    }

    @Test
    fun sosIsSentEvenWhenAndroidDestroysTheServiceOnRespond() {
        sendSos = { _, _ -> delay(20); events += "delivered" }
        call(scam)
        assertEquals(1, count("alert:$scam"))
        assertEquals(1, count("sos:$scam:15.0"))
        assertEquals(1, count("delivered"))
    }

    @Test
    fun tenScamCallsProduceExactlyTenSos() {
        val guard = guard()
        repeat(10) { call("090000000$it", guard = guard) }
        assertEquals(10, count("sos:"))
        repeat(10) { assertEquals(1, count("sos:090000000$it:")) }
        assertEquals(10, count("respond"))
    }

    @Test
    fun simultaneousCallsAreHandledIndependently() = runBlocking {
        val guard = guard()
        (0..4).map { i -> launch(Dispatchers.Default) { guard.handle("090000000$i") { events += "respond" } } }.joinAll()
        settle()
        assertEquals(5, count("sos:"))
        assertEquals(5, count("respond"))
    }

    @Test
    fun phoneRingsBeforeTheAlertAndNeverWaitsForSos() = runBlocking {
        val release = CompletableDeferred<Unit>()
        sendSos = { _, _ -> release.await(); events += "delivered" }
        withTimeout(5_000) { guard().handle(scam) { events += "respond" } }
        val order = synchronized(events) { events.toList() }
        assertTrue(order.indexOf("respond") >= 0)
        assertTrue(order.indexOf("respond") < order.indexOf("alert:$scam"))
        assertEquals(0, count("delivered"))
        release.complete(Unit)
        settle()
        assertEquals(1, count("delivered"))
    }

    @Test
    fun scoreAndLevelBoundariesDecideAlertAndSosTogether() {
        val cases = listOf(
            Triple(0.0, "HIGH_RISK", false) to 1,
            Triple(24.9, "HIGH_RISK", false) to 1,
            Triple(24.999, "HIGH_RISK", false) to 1,
            Triple(25.0, "HIGH_RISK", false) to 0,
            Triple(25.001, "HIGH_RISK", false) to 0,
            Triple(25.0, "CRITICAL", false) to 1,
            Triple(100.0, "CRITICAL", false) to 1,
            Triple(100.0, "SAFE", true) to 1,
            Triple(100.0, "SAFE", false) to 0,
            Triple(50.0, "UNVERIFIED_OFFLINE", false) to 0
        )
        for ((input, expected) in cases) {
            events.clear()
            lookup = { dto(it, input.first, input.second, input.third) }
            call(scam)
            assertEquals("alert $input", expected, count("alert:"))
            assertEquals("sos $input", expected, count("sos:"))
            assertEquals("respond $input", 1, count("respond"))
        }
    }

    @Test
    fun contactsAreNeverLookedUpOrAlerted() {
        inContacts = { true }
        call(scam)
        assertEquals(0, count("lookup") + count("offline") + count("alert") + count("sos") + count("checked"))
        assertEquals(1, count("respond"))
    }

    @Test
    fun everyAnsweredCheckIsCountedOnce() {
        call(scam)
        assertEquals(1, count("checked:CRITICAL"))
        lookup = { safe(it) }
        call(scam)
        assertEquals(1, count("checked:SAFE"))
        lookup = { error("offline") }
        call(scam)
        assertEquals(3, count("checked:"))
    }

    @Test
    fun hiddenNumbersRingWithoutAnyLookup() {
        for (raw in listOf("", " ", "-", ". -")) {
            events.clear()
            call(raw)
            assertEquals("raw='$raw'", listOf("respond"), synchronized(events) { events.toList() })
        }
    }

    @Test
    fun numberIsNormalizedOnceForEveryStep() {
        for (raw in listOf("+84900000001", "84900000001", "0900 000 001", "+84 900-000.001")) {
            events.clear()
            call(raw)
            assertEquals("raw=$raw", 1, count("contacts:$scam"))
            assertEquals("raw=$raw", 1, count("lookup:$scam"))
            assertEquals("raw=$raw", 1, count("alert:$scam"))
            assertEquals("raw=$raw", 1, count("sos:$scam:"))
        }
    }

    @Test
    fun lookupFailureFallsBackToTheOfflineList() {
        for (known in listOf(true, false)) {
            events.clear()
            lookup = { throw IOException("offline") }
            offline = { if (known) critical(it) else safe(it) }
            call(scam)
            assertEquals("known=$known", 1, count("offline:$scam"))
            assertEquals("known=$known", if (known) 1 else 0, count("sos:"))
            assertEquals("known=$known", 1, count("respond"))
        }
    }

    @Test
    fun lookupThatNeverAnswersStillLetsThePhoneRing() {
        timeoutMs = 80
        lookup = { awaitCancellation() }
        offline = { critical(it) }
        val start = System.nanoTime()
        call(scam)
        assertTrue((System.nanoTime() - start) / 1_000_000 < 1_500)
        assertEquals(1, count("respond"))
        assertEquals(1, count("sos:"))
    }

    @Test
    fun lookupInsideTheDeadlineUsesTheOnlineVerdict() {
        timeoutMs = 3_000
        lookup = { delay(200); critical(it) }
        call(scam)
        assertEquals(0, count("offline"))
        assertEquals(1, count("sos:"))
    }

    @Test
    fun lookupPastTheDeadlineIgnoresTheLateVerdict() {
        timeoutMs = 100
        lookup = { delay(1_500); critical(it) }
        call(scam)
        assertEquals(1, count("offline:$scam"))
        assertEquals(0, count("alert") + count("sos"))
        assertEquals(1, count("respond"))
    }

    @Test
    fun failuresInOneStepNeverBlockTheOthers() {
        inContacts = { throw IllegalStateException("contacts") }
        call(scam)
        assertEquals(1, count("sos:"))

        events.clear()
        inContacts = { false }
        showAlert = { _, _ -> throw IllegalStateException("overlay") }
        call(scam)
        assertEquals(1, count("sos:"))
        assertEquals(1, count("respond"))
    }

    @Test
    fun aFailingRespondCallbackStillRaisesTheAlarmOnce() = runBlocking {
        val responses = AtomicInteger()
        guard().handle(scam) { responses.incrementAndGet(); throw IllegalStateException("telecom") }
        settle()
        assertEquals(1, responses.get())
        assertEquals(1, count("alert:"))
        assertEquals(1, count("sos:"))
    }

    @Test
    fun aFailedSosDoesNotStopLaterCalls() {
        val attempts = AtomicInteger()
        sendSos = { _, _ -> if (attempts.incrementAndGet() == 1) throw IOException("429") }
        val guard = guard()
        call(scam, guard = guard)
        call(scam, guard = guard)
        assertEquals(2, attempts.get())
    }

    @Test
    fun callEndedBeforeTheVerdictRaisesNothing() = runBlocking {
        val lookupStarted = CompletableDeferred<Unit>()
        lookup = { lookupStarted.complete(Unit); awaitCancellation() }
        val serviceScope = newScope()
        val job = serviceScope.launch { guard().handle(scam) { events += "respond" } }
        withTimeout(5_000) { lookupStarted.await() }
        serviceScope.cancel()
        withTimeout(5_000) { job.join() }
        settle()
        assertEquals(0, count("alert") + count("sos") + count("offline"))
        assertEquals(1, count("respond"))
    }

    @Test
    fun offlineFallbackReceivesNormalizedNumber() {
        lookup = { throw IOException("offline") }
        offline = { critical(it) }
        call("+84 900-000.001")
        assertEquals(1, count("offline:$scam"))
        assertEquals(1, count("alert:$scam"))
        assertEquals(1, count("sos:$scam:"))
        assertEquals(1, count("respond"))
    }

    @Test
    fun alertAndSosReceiveTheExactVerdictDetails() {
        val expected = VerificationDto(
            entity_type = "phone_number",
            entity_value = scam,
            credit_score = 12.5,
            risk_level = "CRITICAL",
            trigger_sos = true,
            graph_depth = 2,
            message = "Giả danh công an",
            detected_patterns = listOf("Mạo danh cơ quan nhà nước")
        )
        val alertVerdict = AtomicReference<VerificationDto>()
        val sosVerdict = AtomicReference<VerificationDto>()
        lookup = { expected }
        showAlert = { _, v -> alertVerdict.set(v) }
        sendSos = { _, v -> sosVerdict.set(v) }
        call(scam)
        assertEquals(expected, alertVerdict.get())
        assertEquals(expected, sosVerdict.get())
    }

    @Test
    fun defaultTimeoutAllowsNormalOnlineLookup() {
        val defaultGuard = IncomingCallGuard(
            sosScope = appScope,
            isInContacts = { events += "contacts:$it"; false },
            lookup = { events += "lookup:$it"; delay(30); critical(it) },
            offline = { events += "offline:$it"; safe(it) },
            showAlert = { n, _ -> events += "alert:$n" },
            sendSos = { n, v -> events += "sos:$n:${v.credit_score}" }
        )
        call(scam, guard = defaultGuard)
        assertEquals(0, count("offline"))
        assertEquals(1, count("alert:$scam"))
        assertEquals(1, count("sos:$scam:"))
        assertEquals(1, count("respond"))
    }

    @Test
    fun lookupCancellationDoesNotFallBackToOfflineOrRaiseAlarm() = runBlocking {
        lookup = { throw CancellationException("aborted") }
        offline = { critical(it) }
        var cancelled = false
        try {
            guard().handle(scam) { events += "respond" }
        } catch (_: CancellationException) {
            cancelled = true
        }
        settle()
        assertTrue(cancelled)
        assertEquals(0, count("offline") + count("alert") + count("sos"))
        assertEquals(1, count("respond"))
    }

    @Test
    fun offlineFailureStillLetsThePhoneRingOnce() = runBlocking {
        lookup = { throw IOException("offline") }
        offline = { throw IllegalStateException("storage") }
        guard().handle(scam) { events += "respond" }
        settle()
        assertEquals(1, count("respond"))
        assertEquals(0, count("alert") + count("sos"))
    }
}
