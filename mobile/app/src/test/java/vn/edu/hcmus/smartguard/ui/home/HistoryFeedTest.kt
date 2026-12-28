package vn.edu.hcmus.smartguard.ui.home

import java.io.IOException
import java.time.LocalDateTime
import java.time.ZoneId
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.withContext
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class HistoryFeedTest {
    private val an = "0900000001"
    private val binh = "0900000002"
    private val noon = LocalDateTime.of(2026, 12, 28, 12, 0).atZone(ZoneId.systemDefault()).toInstant()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
    private val asked = mutableListOf<String>()
    private var answer: suspend (String) -> List<Map<String, Any?>> = { emptyList() }
    private val feed = HistoryFeed(scope, now = { noon.toEpochMilli() }) { phone ->
        asked += phone
        answer(phone)
    }

    @After
    fun tearDown() = scope.cancel()

    private fun records(count: Int) = List(count) {
        mapOf<String, Any?>(
            "entity_type" to "phone_number", "entity_value" to "0977000111", "credit_score" to 5.0,
            "risk_level" to "CRITICAL", "created_at" to noon.toString()
        )
    }

    private fun shown(): Int? = (feed.state as? HistoryState.Ready)?.entries?.size

    private fun refused() = HttpException(Response.error<Any>(401, "{}".toResponseBody(null)))

    @Test
    fun checksMadeElsewhereShowUpInTheListAndInTodaysNumbers() {
        answer = { records(1) }
        feed.poll(an)
        assertEquals(1, shown())
        assertEquals(1, feed.today?.dangerous)

        answer = { records(4) }
        feed.poll(an)
        assertEquals(4, shown())
        assertEquals(4, feed.today?.total)
        assertEquals(listOf(an, an), asked)
    }

    @Test
    fun aLostConnectionKeepsWhatIsAlreadyShown() {
        answer = { throw IOException("offline") }
        feed.poll(an)
        assertEquals(HistoryState.Failed, feed.state)
        assertNull(feed.today)

        answer = { records(2) }
        feed.poll(an)
        answer = { throw IOException("offline") }
        feed.poll(an)
        assertEquals(2, shown())
        assertEquals(2, feed.today?.total)
    }

    @Test
    fun aPollWaitsForTheRunningCallButACheckAsksAgain() {
        val slow = CompletableDeferred<List<Map<String, Any?>>>()
        answer = { slow.await() }
        feed.poll(an)
        feed.poll(an)
        assertEquals(1, asked.size)
        assertEquals(HistoryState.Loading, feed.state)

        answer = { records(3) }
        feed.reload(an)
        assertEquals(3, shown())
        slow.complete(records(1))
        assertEquals(3, shown())
    }

    @Test
    fun anotherAccountNeverSeesTheOldNumbers() {
        val slow = CompletableDeferred<List<Map<String, Any?>>>()
        answer = { records(3) }
        feed.poll(an)
        answer = { phone -> if (phone == an) withContext(NonCancellable) { slow.await() } else CompletableDeferred<List<Map<String, Any?>>>().await() }
        feed.reload(an)
        feed.poll(binh)
        assertEquals(HistoryState.Loading, feed.state)
        assertNull(feed.today)
        slow.complete(records(3))
        assertEquals(HistoryState.Loading, feed.state)
        assertNull(feed.today)
        assertEquals(listOf(an, an, binh), asked)
    }

    @Test
    fun withoutAnAccountNothingIsAskedAndTheOldNumbersAreGone() {
        feed.poll(null)
        assertEquals(HistoryState.NeedSignIn, feed.state)
        assertEquals(emptyList<String>(), asked)

        answer = { records(2) }
        feed.poll(an)
        feed.poll(null)
        assertEquals(HistoryState.NeedSignIn, feed.state)
        assertNull(feed.today)
    }

    @Test
    fun aRefusedAccountIsAskedToSignInAgain() {
        answer = { records(2) }
        feed.poll(an)
        answer = { throw refused() }
        feed.poll(an)
        assertEquals(HistoryState.NeedSignIn, feed.state)
        assertNull(feed.today)
    }

    @Test
    fun retryShowsThatItIsLoading() {
        answer = { throw IOException("offline") }
        feed.poll(an)
        answer = { CompletableDeferred<List<Map<String, Any?>>>().await() }
        feed.poll(an)
        assertEquals(HistoryState.Failed, feed.state)
        feed.retry(an)
        assertEquals(HistoryState.Loading, feed.state)
    }
}
