package vn.edu.hcmus.smartguard.data.remote

import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class OwnerApiTest {
    private val calls = mutableListOf<String>()

    private inner class NamedApi(private val name: String, private val failure: Throwable? = null) : SmartGuardApiService {
        override suspend fun verifyEntity(body: VerifyEntityPayload): ApiEnvelope<VerificationDto> = error("unused")
        override suspend fun verifyUrl(body: UrlInspectPayload): ApiEnvelope<UrlInspectDto> = error("unused")
        override suspend fun verifyVietQr(body: VietQrPayload): ApiEnvelope<VietQrDataDto> = error("unused")
        override suspend fun triggerSos(body: SosTriggerPayload): Map<String, Any> = error("unused")
        override suspend fun registerDevice(body: RegisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun unregisterDevice(body: UnregisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun getHistory(userId: String?, limit: Int): ApiEnvelope<List<Map<String, Any>>> = error("unused")
        override suspend fun keepAlive(): Map<String, Any> {
            calls += name
            failure?.let { throw it }
            return mapOf("by" to name)
        }
    }

    private fun http(code: Int) = HttpException(Response.error<Any>(code, "{}".toResponseBody(null)))

    private fun ask(phone: String, signedIn: String?, signedFailure: Throwable? = null, openFailure: Throwable? = null) =
        runBlocking {
            OwnerApi(NamedApi("open", openFailure), NamedApi("signed", signedFailure)) { signedIn }
                .call(phone) { it.keepAlive() }["by"]
        }

    @Test
    fun theTokenGoesOnlyWithTheSignedInNumber() {
        assertEquals("signed", ask("0900000001", "0900000001"))
        assertEquals("signed", ask("+84 900 000 001", "0900000001"))
        assertEquals("open", ask("0900000002", "0900000001"))
        assertEquals("open", ask("0900000001", null))
        assertEquals(listOf("signed", "signed", "open", "open"), calls)
    }

    @Test
    fun aRefusedTokenFallsBackToTheOpenCall() {
        listOf(401, 403).forEach { code ->
            calls.clear()
            assertEquals("open", ask("0900000001", "0900000001", http(code)))
            assertEquals(listOf("signed", "open"), calls)
        }
    }

    @Test
    fun otherFailuresAreReportedAndNotSentTwice() {
        listOf(http(500), http(404), IOException("offline"), CancellationException("closed")).forEach { failure ->
            calls.clear()
            val seen = runCatching { ask("0900000001", "0900000001", failure) }.exceptionOrNull()
            assertEquals(failure.javaClass, seen?.javaClass)
            assertEquals(listOf("signed"), calls)
        }
    }

    @Test
    fun aRefusalOfTheOpenCallReachesTheCaller() {
        val refused = http(403)
        val seen = runCatching { ask("0900000001", "0900000001", http(401), refused) }.exceptionOrNull()
        assertTrue(seen is HttpException)
        assertSame(refused, seen)
    }
}
