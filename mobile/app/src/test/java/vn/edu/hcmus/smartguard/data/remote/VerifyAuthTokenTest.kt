package vn.edu.hcmus.smartguard.data.remote

import java.io.IOException
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.domain.LookupRequest
import vn.edu.hcmus.smartguard.service.call.IncomingCallGuard
import vn.edu.hcmus.smartguard.service.notification.SmartGuardNotificationListenerService

class VerifyAuthTokenTest {
    private fun httpError(code: Int) = HttpException(Response.error<Any>(code, "{}".toResponseBody()))

    private class RecordingApi(
        private val entityFn: (VerifyEntityPayload) -> VerificationDto = { p ->
            VerificationDto(p.entity_type, p.value, 90.0, "SAFE", false, 0, "ok")
        },
        private val urlFn: (UrlInspectPayload) -> UrlInspectDto = { p ->
            UrlInspectDto(p.url, "example.com", false, null, null, 0.0, false, "ok", true)
        },
        private val qrFn: (VietQrPayload) -> VietQrDataDto = {
            VietQrDataDto("970436", "VCB", "190000000123", null, null, VietQrRiskDto(90.0, "SAFE", false, true))
        }
    ) : SmartGuardApiService {
        var calls = 0
        var lastUserId: String? = null
        override suspend fun verifyEntity(body: VerifyEntityPayload): ApiEnvelope<VerificationDto> {
            calls += 1
            lastUserId = body.user_id
            return ApiEnvelope(true, entityFn(body), null)
        }
        override suspend fun verifyUrl(body: UrlInspectPayload): ApiEnvelope<UrlInspectDto> {
            calls += 1
            lastUserId = body.user_id
            return ApiEnvelope(true, urlFn(body), null)
        }
        override suspend fun verifyVietQr(body: VietQrPayload): ApiEnvelope<VietQrDataDto> {
            calls += 1
            lastUserId = body.user_id
            return ApiEnvelope(true, qrFn(body), null)
        }
        override suspend fun triggerSos(body: SosTriggerPayload): Map<String, Any> = error("unused")
        override suspend fun registerDevice(body: RegisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun unregisterDevice(body: UnregisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun keepAlive(): Map<String, Any> = error("unused")
        override suspend fun getHistory(userId: String?, limit: Int): ApiEnvelope<List<Map<String, Any>>> = error("unused")
    }

    @Test
    fun signedInOwnerUsesAuthenticatedApiForAllVerifyTypes() = runBlocking {
        val open = RecordingApi()
        val signed = RecordingApi()
        val owner = OwnerApi(open, signed) { "0900000111" }
        val service = LookupService(api = open, ownerVerifyApi = owner, signedInPhone = { "0900000111" })

        service.lookup(LookupRequest.Entity("phone_number", "0900000222"), "0900000111")
        service.lookup(LookupRequest.Entity("bank_account", "190000000123"), "0900000111")
        service.lookup(LookupRequest.Entity("domain", "https://example.com"), "0900000111")
        service.lookup(LookupRequest.VietQr("000201"), "0900000111")

        assertEquals(4, signed.calls)
        assertEquals(0, open.calls)
    }

    @Test
    fun signedOutOrDifferentOwnerNeverSendsToken() = runBlocking {
        val open = RecordingApi()
        val signed = RecordingApi()
        val owner = OwnerApi(open, signed) { "0900000111" }

        EntityVerifier.verify("phone_number", "0900000222", userId = null, api = open, ownerApi = owner)
        EntityVerifier.verify("phone_number", "0900000222", userId = "0900000999", api = open, ownerApi = owner)
        val googleOwner = OwnerApi(open, signed) { null }
        EntityVerifier.verify("phone_number", "0900000222", userId = "gg_123", api = open, ownerApi = googleOwner)

        assertEquals(0, signed.calls)
        assertEquals(3, open.calls)
    }

    @Test
    fun http401And403RetryExactlyOnceWithoutTokenBut500AndNetworkDoNot() = runBlocking {
        for (code in listOf(401, 403)) {
            val open = RecordingApi()
            val signed = RecordingApi(entityFn = { throw httpError(code) })
            val owner = OwnerApi(open, signed) { "0900000111" }
            val result = EntityVerifier.verify("phone_number", "0900000222", "0900000111", api = open, ownerApi = owner)
            assertEquals("code=$code", "SAFE", result.risk_level)
            assertEquals("code=$code", 1, signed.calls)
            assertEquals("code=$code", 1, open.calls)
        }

        val open500 = RecordingApi()
        val signed500 = RecordingApi(entityFn = { throw httpError(500) })
        val owner500 = OwnerApi(open500, signed500) { "0900000111" }
        val r500 = EntityVerifier.verify("phone_number", "0900000222", "0900000111", api = open500, ownerApi = owner500)
        assertEquals("UNVERIFIED_OFFLINE", r500.risk_level)
        assertEquals(1, signed500.calls)
        assertEquals(0, open500.calls)

        val openNet = RecordingApi()
        val signedNet = RecordingApi(entityFn = { throw IOException("offline") })
        val ownerNet = OwnerApi(openNet, signedNet) { "0900000111" }
        val rNet = EntityVerifier.verify("phone_number", "0900000222", "0900000111", api = openNet, ownerApi = ownerNet)
        assertEquals("UNVERIFIED_OFFLINE", rNet.risk_level)
        assertEquals(1, signedNet.calls)
        assertEquals(0, openNet.calls)
    }

    @Test
    fun incomingCallStillRespondsWithinBudgetAfter401Retry() = runBlocking {
        var responded = false
        val open = RecordingApi(entityFn = {
            VerificationDto("phone_number", "0900000666", 15.0, "CRITICAL", true, 1, "bad")
        })
        val signed = RecordingApi(entityFn = { throw httpError(401) })
        val owner = OwnerApi(open, signed) { "0900000111" }
        val start = System.currentTimeMillis()
        val guard = IncomingCallGuard(
            sosScope = this,
            isInContacts = { false },
            lookup = { EntityVerifier.verify("phone_number", it, "0900000111", api = open, ownerApi = owner) },
            offline = { VerificationDto("phone_number", it, 50.0, "UNVERIFIED_OFFLINE", false, 0, "off") },
            showAlert = { _, _ -> },
            sendSos = { _, _ -> },
            timeoutMs = 3_500L
        )
        guard.handle("0900000666") { responded = true }
        val elapsed = System.currentTimeMillis() - start
        assertTrue(responded)
        assertTrue("elapsed=$elapsed", elapsed <= 3_500L)
        assertEquals(1, signed.calls)
        assertEquals(1, open.calls)
    }

    @Test
    fun incomingCallTimeoutCapsSlowRetry() = runBlocking {
        var responded = false
        val start = System.currentTimeMillis()
        val guard = IncomingCallGuard(
            sosScope = this,
            isInContacts = { false },
            lookup = { delay(5_000L); VerificationDto("phone_number", it, 90.0, "SAFE", false, 0, "ok") },
            offline = { VerificationDto("phone_number", it, 50.0, "UNVERIFIED_OFFLINE", false, 0, "off") },
            showAlert = { _, _ -> },
            sendSos = { _, _ -> },
            timeoutMs = 300L
        )
        guard.handle("0900000666") { responded = true }
        val elapsed = System.currentTimeMillis() - start
        assertTrue(responded)
        assertTrue("elapsed=$elapsed", elapsed < 1_500L)
        assertFalse(false)
    }

    @Test
    fun linkFromMessageStillOmitsOwnerAndToken() {
        assertNull(SmartGuardNotificationListenerService.ownerOf("domain", "0900000111"))
    }
}
