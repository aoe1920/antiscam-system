package vn.edu.hcmus.smartguard.domain

import java.io.IOException
import java.util.Calendar
import java.util.Collections
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.remote.SosTriggerPayload

class SosSenderTest {
    private val sending = "Đang gửi SOS… Nếu gấp, hãy gọi trực tiếp cho người thân."
    private val missingPhone = "Hãy đăng nhập, hoặc lưu SĐT của bạn ở tab Gia đình, trước khi phát SOS."
    private val owner = "0911111111"

    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Unconfined + CoroutineExceptionHandler { _, error -> uncaught += error }
    )
    private val requests = mutableListOf<SosTriggerPayload>()
    private var answer = CompletableDeferred<Map<String, Any>>()
    private var clock = 1_000_000L
    private val sender = SosSender(scope, now = { clock }) { requests += it; answer.await() }

    private fun send(phone: String? = owner, entity: String = "0900000001", location: Pair<Double, Double>? = null) =
        sender.send(phone, entity, location)

    private fun sentTo(count: Int): Map<String, Any> = mapOf(
        "success" to true,
        "deliveries" to List(count) { mapOf("guardian_phone" to "09%08d".format(it), "delivery_status" to "SENT") }
    )

    private fun assertStatus(isSending: Boolean, message: String?) =
        assertEquals(isSending to message, sender.status.value.let { it.sending to it.message })

    @After
    fun nothingMayCrashTheApp() {
        scope.cancel()
        assertEquals(emptyList<Throwable>(), uncaught.toList())
    }

    @Test
    fun startsIdleWithNothingToShow() {
        assertStatus(false, null)
    }

    @Test
    fun showsProgressUntilTheServerAnswersThenTheRealOutcome() {
        send()
        assertStatus(true, sending)
        answer.complete(sentTo(2))
        assertStatus(false, "Đã gửi SOS tới 2 người bảo hộ.")
    }

    @Test
    fun sendsTheOwnerEntityAndLocation() {
        send(entity = "  0900000001 ", location = 10.76 to 106.66)
        val expected = SosTriggerPayload(
            user_id = owner,
            suspicious_entity = "0900000001",
            credit_score = 10.0,
            incident_type = "MANUAL_BUTTON",
            lat = 10.76,
            lng = 106.66
        )
        assertEquals(listOf(expected), requests)
    }

    @Test
    fun sendsWithoutEntityOrLocation() {
        for (blank in listOf("", " ", "\n\t")) {
            requests.clear()
            answer = CompletableDeferred(sentTo(1))
            send(entity = blank)
            assertEquals("Không rõ", requests.single().suspicious_entity)
            assertNull(requests.single().lat)
            assertNull(requests.single().lng)
        }
    }

    @Test
    fun pressingAgainWhileSendingDoesNotSendTwice() {
        repeat(5) { send() }
        send(entity = "0900000002")
        send(phone = null)
        assertEquals(1, requests.size)
        assertStatus(true, sending)
        answer.complete(sentTo(1))
        assertStatus(false, "Đã gửi SOS tới 1 người bảo hộ.")
    }

    @Test
    fun canSendAgainAfterSuccessAndAfterFailure() {
        answer.complete(sentTo(1))
        send()
        answer = CompletableDeferred<Map<String, Any>>().apply { completeExceptionally(IOException()) }
        send()
        assertStatus(false, SosOutcome.NETWORK)
        answer = CompletableDeferred()
        send()
        assertStatus(true, sending)
        assertEquals(3, requests.size)
    }

    @Test
    fun everyFailureUnlocksTheButtonAndExplainsWhy() {
        val tooSoon = HttpException(Response.error<Any>(429, "{}".toResponseBody()))
        val cases = listOf(
            tooSoon to SosOutcome.COOLDOWN,
            HttpException(Response.error<Any>(500, "{}".toResponseBody())) to SosOutcome.NETWORK,
            IOException("timeout") to SosOutcome.NETWORK,
            IllegalStateException() to SosOutcome.NETWORK
        )
        for ((error, message) in cases) {
            answer = CompletableDeferred<Map<String, Any>>().apply { completeExceptionally(error) }
            send()
            assertStatus(false, message)
        }
    }

    @Test
    fun withoutSavedPhoneItAsksForOneAndSendsNothing() {
        send(phone = null)
        assertStatus(false, missingPhone)
        assertEquals(0, requests.size)
        send()
        assertStatus(true, sending)
    }

    @Test
    fun anotherActionClearsAnOldResultButNeverHidesASosInProgress() {
        sender.clearResult()
        assertStatus(false, null)

        send()
        sender.clearResult()
        assertStatus(true, sending)

        answer.complete(sentTo(1))
        assertStatus(false, "Đã gửi SOS tới 1 người bảo hộ.")
        clock += 60_000
        sender.clearResult()
        assertStatus(false, null)

        send(phone = null)
        sender.clearResult()
        assertStatus(false, null)
    }

    @Test
    fun aResultThatJustArrivedStaysReadableForFiveSeconds() {
        val sent = "Đã gửi SOS tới 1 người bảo hộ."
        for ((elapsed, expected) in listOf(0L to sent, 4_999L to sent, 5_000L to null, 5_001L to null, -1L to null)) {
            clock = 1_000_000L
            answer = CompletableDeferred(sentTo(1))
            send()
            clock += elapsed
            sender.clearResult()
            assertEquals("elapsed=$elapsed", expected, sender.status.value.message)
        }
    }

    @Test
    fun aFinishedResultSaysWhenItHappened() {
        clock = Calendar.getInstance().apply { set(2026, Calendar.DECEMBER, 2, 9, 5, 59) }.timeInMillis
        assertNull(sender.status.value.text)
        send(phone = null)
        assertEquals(missingPhone, sender.status.value.text)
        send()
        assertEquals(sending, sender.status.value.text)
        answer.complete(sentTo(1))
        clock += 3_600_000
        assertEquals("Lúc 09:05 ngày 02/12: Đã gửi SOS tới 1 người bảo hộ.", sender.status.value.text)
    }

    @Test
    fun longTextIsCutToWhatTheServerAccepts() {
        for (length in listOf(1, 254, 255, 256, 5_000)) {
            requests.clear()
            answer = CompletableDeferred(sentTo(1))
            send(entity = "  " + "a".repeat(length) + "  ")
            assertEquals("a".repeat(minOf(length, 255)), requests.single().suspicious_entity)
        }
    }

    @Test
    fun pressingAgainBeforeTheRequestStartsDoesNotSendTwice() {
        val queue = ArrayDeque<Runnable>()
        val mainLike = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) {
                queue += block
            }
        }
        var calls = 0
        val queued = SosSender(CoroutineScope(SupervisorJob() + mainLike)) { calls++; sentTo(1) }
        repeat(3) { queued.send(owner, "", null) }
        assertEquals(true, queued.status.value.sending)
        while (queue.isNotEmpty()) queue.removeFirst().run()
        assertEquals(1, calls)
        assertEquals("Đã gửi SOS tới 1 người bảo hộ.", queued.status.value.message)
    }

    @Test
    fun anAnswerThatReachedNobodyIsNotShownAsSent() {
        fun status(value: String) = mapOf(
            "success" to true,
            "deliveries" to listOf(mapOf("guardian_phone" to "0900000001", "delivery_status" to value))
        )
        val cases = listOf(
            mapOf("success" to true, "deliveries" to emptyList<Any>()) to SosOutcome.NOBODY,
            status("PENDING") to SosOutcome.OFFLINE,
            status("FAILED") to SosOutcome.FAILED
        )
        for ((body, message) in cases) {
            answer = CompletableDeferred(body)
            send()
            assertStatus(false, message)
        }
    }

    @Test
    fun missingPhoneReplacesAnOlderResult() {
        answer.complete(sentTo(1))
        send()
        send(phone = null)
        assertStatus(false, missingPhone)
        assertEquals(1, requests.size)
        sender.clearResult()
        assertStatus(false, null)
    }
}
