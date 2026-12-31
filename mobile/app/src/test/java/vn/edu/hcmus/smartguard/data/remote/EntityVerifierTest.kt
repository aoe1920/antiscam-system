package vn.edu.hcmus.smartguard.data.remote

import java.io.IOException
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.domain.ProtectionMode

class EntityVerifierTest {
    private class FakeApi(private val failing: Boolean = false) : SmartGuardApiService {
        var lastEntity: VerifyEntityPayload? = null
        var lastUrl: UrlInspectPayload? = null

        override suspend fun verifyEntity(body: VerifyEntityPayload): ApiEnvelope<VerificationDto> {
            if (failing) throw IOException("offline")
            lastEntity = body
            return ApiEnvelope(
                true,
                VerificationDto(body.entity_type, body.value, 100.0, "SAFE", false, 0, "ok"),
                null
            )
        }

        override suspend fun verifyUrl(body: UrlInspectPayload): ApiEnvelope<UrlInspectDto> {
            if (failing) throw IOException("offline")
            lastUrl = body
            return ApiEnvelope(
                true,
                UrlInspectDto(body.url, "vcb-xacminh.top", true, "FAKE_BANK", "VCB", 95.0, false, "Đã kiểm tra đầy đủ"),
                null
            )
        }

        override suspend fun verifyVietQr(body: VietQrPayload): ApiEnvelope<VietQrDataDto> = error("unused")
        override suspend fun triggerSos(body: SosTriggerPayload): Map<String, Any> = error("unused")
        override suspend fun registerDevice(body: RegisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun unregisterDevice(body: UnregisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun getHistory(userId: String?, limit: Int): ApiEnvelope<List<Map<String, Any>>> =
            error("unused")
        override suspend fun keepAlive(): Map<String, Any> = error("unused")
    }

    @After
    fun reset() = LocalOfflineBlacklist.setNumbers(emptyList())

    @Test
    fun phoneIsNormalizedBeforeSending() = runBlocking {
        val api = FakeApi()
        EntityVerifier.verify("phone_number", " 0912 345.678 ", api = api)
        assertEquals("0912345678", api.lastEntity?.value)
        assertNull(api.lastEntity?.content_text)
    }

    @Test
    fun contentTextIsSentForNlpAnalysis() = runBlocking {
        val api = FakeApi()
        EntityVerifier.verify("content_text", "Bạn trúng thưởng, chuyển phí gấp", api = api)
        assertEquals("Bạn trúng thưởng, chuyển phí gấp", api.lastEntity?.content_text)
    }

    @Test
    fun protectionModeIsSentWithTextOnly() = runBlocking {
        val api = FakeApi()
        EntityVerifier.verify("content_text", "Bạn trúng thưởng", api = api)
        assertEquals("STRICT", api.lastEntity?.protection_mode)
        EntityVerifier.verify("content_text", "Bạn trúng thưởng", api = api, protection = ProtectionMode.RELAXED)
        assertEquals("RELAXED", api.lastEntity?.protection_mode)
        for (type in listOf("phone_number", "bank_account")) {
            EntityVerifier.verify(type, "0977000111", api = api, protection = ProtectionMode.RELAXED)
            assertNull(type, api.lastEntity?.protection_mode)
        }
    }

    @Test
    fun everyKindOfCheckIsKeptUnderTheAccount() = runBlocking {
        val api = FakeApi()
        EntityVerifier.verify("domain", "https://vcb-xacminh.top/login", "0900000001", api)
        assertEquals("0900000001", api.lastUrl?.user_id)
        assertEquals("ANDROID", api.lastUrl?.channel)
        for (type in listOf("phone_number", "bank_account", "content_text")) {
            EntityVerifier.verify(type, "0977000111", "0900000001", api)
            assertEquals(type, "0900000001", api.lastEntity?.user_id)
            assertEquals(type, "ANDROID", api.lastEntity?.channel)
        }
        EntityVerifier.verify("domain", "https://vcb-xacminh.top/login", api = api)
        assertNull(api.lastUrl?.user_id)
    }

    @Test
    fun domainGoesToUrlEndpoint() = runBlocking {
        val api = FakeApi()
        val v = EntityVerifier.verify("domain", "https://vcb-xacminh.top/login", api = api)
        assertNull(api.lastEntity)
        assertEquals("https://vcb-xacminh.top/login", api.lastUrl?.url)
        assertEquals("CRITICAL", v.risk_level)
        assertEquals(5.0, v.credit_score, 0.001)
        assertTrue(v.trigger_sos)
    }

    @Test
    fun suspiciousTldIsCautionNotRed() {
        val v = EntityVerifier.fromUrlResult(
            "https://abc.xyz",
            UrlInspectDto("https://abc.xyz", "abc.xyz", false, "SUSPICIOUS_TLD", null, 45.0, true, null)
        )
        assertEquals("CAUTION", v.risk_level)
        assertFalse(v.trigger_sos)
    }

    @Test
    fun phoneFallsBackToOfflineBlacklistWhenApiFails() = runBlocking {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001"))
        val v = EntityVerifier.verify("phone_number", "+84900000001", api = FakeApi(failing = true))
        assertEquals("CRITICAL", v.risk_level)
    }

    @Test
    fun nonPhoneFallsBackToUnverifiedWhenApiFails() = runBlocking {
        val v = EntityVerifier.verify("bank_account", "1234567890", api = FakeApi(failing = true))
        assertEquals("UNVERIFIED_OFFLINE", v.risk_level)
        assertEquals("bank_account", v.entity_type)
    }
}
