package vn.edu.hcmus.smartguard.data.remote

import com.google.gson.JsonSyntaxException
import java.io.IOException
import java.net.SocketTimeoutException
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.runBlocking
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist

class EntityVerifierBoundaryTest {
    private class FakeApi(
        private val entity: (VerifyEntityPayload) -> VerificationDto? = { null },
        private val url: (UrlInspectPayload) -> UrlInspectDto? = { null }
    ) : SmartGuardApiService {
        val entityCalls = mutableListOf<VerifyEntityPayload>()
        val urlCalls = mutableListOf<UrlInspectPayload>()

        override suspend fun verifyEntity(body: VerifyEntityPayload): ApiEnvelope<VerificationDto> {
            entityCalls += body
            return ApiEnvelope(true, entity(body), null)
        }

        override suspend fun verifyUrl(body: UrlInspectPayload): ApiEnvelope<UrlInspectDto> {
            urlCalls += body
            return ApiEnvelope(true, url(body), null)
        }

        override suspend fun verifyVietQr(body: VietQrPayload): ApiEnvelope<VietQrDataDto> = error("unused")
        override suspend fun triggerSos(body: SosTriggerPayload): Map<String, Any> = error("unused")
        override suspend fun registerDevice(body: RegisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun unregisterDevice(body: UnregisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun getHistory(userId: String?, limit: Int): ApiEnvelope<List<Map<String, Any>>> = error("unused")
        override suspend fun keepAlive(): Map<String, Any> = error("unused")
    }

    private val types = listOf("phone_number", "bank_account", "domain", "content_text")

    private fun urlResult(
        malicious: Boolean? = false,
        penalty: Double? = 0.0,
        threat: String? = null,
        brand: String? = null,
        note: String? = null,
        normalized: String? = "https://a.top"
    ) = UrlInspectDto(normalized, "a.top", malicious, threat, brand, penalty, false, note)

    @Before
    @After
    fun reset() = LocalOfflineBlacklist.setNumbers(emptyList())

    @Test
    fun penaltyBoundariesMapToLevels() {
        val cases = listOf(
            null to (100.0 to "SAFE"), -5.0 to (100.0 to "SAFE"), 0.0 to (100.0 to "SAFE"),
            20.0 to (80.0 to "SAFE"), 20.1 to (79.9 to "CAUTION"),
            50.0 to (50.0 to "CAUTION"), 50.1 to (49.9 to "HIGH_RISK"),
            75.0 to (25.0 to "HIGH_RISK"), 75.1 to (24.9 to "CRITICAL"),
            100.0 to (0.0 to "CRITICAL"), 150.0 to (0.0 to "CRITICAL")
        )
        for ((penalty, expected) in cases) {
            val v = EntityVerifier.fromUrlResult("u", urlResult(penalty = penalty))
            assertEquals("penalty=$penalty", expected.first, v.credit_score, 1e-9)
            assertEquals("penalty=$penalty", expected.second, v.risk_level)
            assertEquals("penalty=$penalty", expected.second == "CRITICAL", v.trigger_sos)
        }
    }

    @Test
    fun maliciousFlagWinsOverAnyPenalty() {
        for (penalty in listOf(null, 0.0, 20.0, 74.9, 100.0)) {
            val v = EntityVerifier.fromUrlResult("u", urlResult(malicious = true, penalty = penalty))
            assertEquals("penalty=$penalty", "CRITICAL", v.risk_level)
            assertTrue("penalty=$penalty", v.trigger_sos)
        }
        assertFalse(EntityVerifier.fromUrlResult("u", urlResult(malicious = null)).trigger_sos)
    }

    @Test
    fun urlReasonIsPlainLanguageAndNeverShowsServerNotes() {
        val fake = "Giả mạo trang chính thức của VCB."
        val cases = listOf(
            urlResult(malicious = true, threat = "FAKE_BANK", brand = "VCB", note = "n") to fake,
            urlResult(malicious = true, brand = "VCB") to fake,
            urlResult(malicious = true, note = "n") to "Có dấu hiệu lừa đảo.",
            urlResult(threat = "FAKE_BANK") to "Giả mạo ngân hàng hoặc ví điện tử.",
            urlResult(threat = "NEW_CODE") to "Có dấu hiệu lừa đảo.",
            urlResult(brand = "VCB") to "",
            urlResult(note = "n") to "",
            urlResult() to ""
        )
        for ((result, expected) in cases) assertEquals(expected, EntityVerifier.fromUrlResult("u", result).message)
    }

    @Test
    fun missingNormalizedUrlFallsBackToTheInput() {
        assertEquals("https://goc.top", EntityVerifier.fromUrlResult("https://goc.top", urlResult(normalized = null)).entity_value)
        assertEquals("https://a.top", EntityVerifier.fromUrlResult("https://goc.top", urlResult()).entity_value)
    }

    @Test
    fun emptyServerDataFallsBackToOffline() = runBlocking {
        for (type in types) {
            assertEquals("type=$type", "UNVERIFIED_OFFLINE", EntityVerifier.verify(type, "0900000001", api = FakeApi()).risk_level)
        }
    }

    @Test
    fun everyOrdinaryFailureFallsBackToOffline() = runBlocking {
        val errors = listOf<Exception>(
            IOException(), SocketTimeoutException(), JsonSyntaxException("bad"), IllegalStateException(),
            HttpException(Response.error<Any>(400, "{}".toResponseBody())),
            HttpException(Response.error<Any>(429, "{}".toResponseBody())),
            HttpException(Response.error<Any>(500, "{}".toResponseBody()))
        )
        for (type in types) for (error in errors) {
            val v = EntityVerifier.verify(type, "0900000001", api = FakeApi({ throw error }, { throw error }))
            assertEquals("type=$type error=$error", "UNVERIFIED_OFFLINE", v.risk_level)
            assertFalse("type=$type error=$error", v.trigger_sos)
        }
    }

    @Test
    fun cancellationIsNeverTurnedIntoAnOfflineVerdict() = runBlocking {
        for (type in types) {
            val cancel = CancellationException("stop")
            try {
                EntityVerifier.verify(type, "0900000001", api = FakeApi({ throw cancel }, { throw cancel }))
                fail("type=$type")
            } catch (e: CancellationException) {
                assertSame(cancel, e)
            }
        }
    }

    @Test
    fun onlyPhonesUseTheOfflineBlacklist() = runBlocking {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001"))
        for (type in types) {
            val v = EntityVerifier.verify(type, "0900000001", api = FakeApi())
            assertEquals("type=$type", if (type == "phone_number") "CRITICAL" else "UNVERIFIED_OFFLINE", v.risk_level)
        }
    }

    @Test
    fun onlineVerdictWinsOverTheOfflineBlacklist() = runBlocking {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001"))
        val online = VerificationDto("phone_number", "0900000001", 100.0, "SAFE", false, 0, "ok")
        assertSame(online, EntityVerifier.verify("phone_number", "0900000001", api = FakeApi({ online })))
    }

    @Test
    fun requestCarriesUserIdAndPrivateTextOnlyWhereNeeded() = runBlocking {
        for (type in types - "domain") {
            val api = FakeApi()
            EntityVerifier.verify(type, " 0900000001 ", userId = "0911111111", api = api)
            val sent = api.entityCalls.single()
            assertEquals("type=$type", type, sent.entity_type)
            assertEquals("type=$type", "0911111111", sent.user_id)
            assertEquals("type=$type", "0900000001", sent.value)
            assertEquals("type=$type", "ANDROID", sent.channel)
            assertEquals("type=$type", if (type == "content_text") "0900000001" else null, sent.content_text)
        }
        val api = FakeApi()
        EntityVerifier.verify("phone_number", "0900000001", api = api)
        assertNull(api.entityCalls.single().user_id)
    }

    @Test
    fun domainIsTrimmedAndSentOnlyToTheUrlEndpoint() = runBlocking {
        val api = FakeApi()
        EntityVerifier.verify("domain", " https://a.top/B?c=1 ", api = api)
        assertEquals("https://a.top/B?c=1", api.urlCalls.single().url)
        assertTrue(api.entityCalls.isEmpty())
    }

    @Test
    fun bankAccountIsSentAsDigitsWithItsLeadingZeros() = runBlocking {
        val cases = mapOf(
            "00000001" to "00000001",
            "84912345678" to "84912345678",
            "1900-1234" to "19001234",
            " 1900.1234.567.890 " to "19001234567890",
            "101 234 567 890" to "101234567890",
            " 1900-12a " to "1900-12a"
        )
        for ((value, sent) in cases) {
            val api = FakeApi()
            EntityVerifier.verify("bank_account", value, api = api)
            assertEquals("value=$value", "bank_account", api.entityCalls.single().entity_type)
            assertEquals("value=$value", sent, api.entityCalls.single().value)
        }
    }

    @Test
    fun urlSchemeIsLowercasedBecauseTheServerRejectsOtherSpellings() = runBlocking {
        val cases = mapOf(
            "Https://vcb.top/A?B=1" to "https://vcb.top/A?B=1",
            "HTTPS://VCB.TOP" to "https://VCB.TOP",
            "hTTp://vcb.top" to "http://vcb.top",
            "vcb.top/HTTPS://x" to "vcb.top/HTTPS://x",
            "WWW.vcb.top" to "WWW.vcb.top"
        )
        for ((value, sent) in cases) {
            val api = FakeApi()
            EntityVerifier.verify("domain", value, api = api)
            assertEquals("value=$value", sent, api.urlCalls.single().url)
        }
    }

    @Test
    fun offlineFallbackCarriesConsistentFieldsAndTrimmedValue() = runBlocking {
        val inputs = listOf(
            "bank_account" to " 19001234567890 ",
            "domain" to " https://a.top/path ",
            "content_text" to " Chuyen khoan gap "
        )
        for ((type, raw) in inputs) {
            val v = EntityVerifier.verify(type, raw, api = FakeApi())
            assertEquals("type=$type entity_type", type, v.entity_type)
            assertEquals("type=$type entity_value", raw.trim(), v.entity_value)
            assertEquals("type=$type score", 50.0, v.credit_score, 1e-9)
            assertEquals("type=$type level", "UNVERIFIED_OFFLINE", v.risk_level)
            assertFalse("type=$type sos", v.trigger_sos)
            assertEquals("type=$type depth", 0, v.graph_depth)
            val expectedMsg = if (type == "bank_account") {
                "Chưa xác thực do thiết bị đang ngoại tuyến"
            } else {
                "Chưa xác thực được do mất kết nối hoặc dữ liệu không hợp lệ"
            }
            assertTrue("type=$type msg=${v.message}", v.message.startsWith(expectedMsg))
        }
    }

    @Test
    fun domainResultUsesDomainEntityTypeAndTrimmedFallbackUrl() = runBlocking {
        val api = FakeApi(url = { urlResult(normalized = null, malicious = false, penalty = 10.0) })
        val v = EntityVerifier.verify("domain", " https://goc.top/login ", api = api)
        assertEquals("domain", v.entity_type)
        assertEquals("https://goc.top/login", v.entity_value)
        assertEquals(90.0, v.credit_score, 1e-9)
        assertEquals("SAFE", v.risk_level)
    }

    @Test
    fun blankUrlMetadataClaimsNothing() {
        for (blank in listOf("", "  ", "\n")) {
            val v = EntityVerifier.fromUrlResult("https://a.top", urlResult(threat = blank, brand = blank, note = blank))
            assertEquals("", v.message)
        }
    }

    @Test
    fun paddedUrlMetadataIsTrimmed() {
        val v = EntityVerifier.fromUrlResult("https://a.top", urlResult(threat = " PHISHING ", brand = " ", note = " Ghi chú "))
        assertEquals("Trang dụ nhập thông tin cá nhân.", v.message)
    }

    @Test
    fun phoneIsNormalizedBeforeTheServerAndTheOfflineBlacklistSeeIt() = runBlocking {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001"))
        for (raw in listOf("+84 900.000.001", "0084-900-000-001", "+84 (0) 900 000 001", " (0900) 000 001 ")) {
            val api = FakeApi()
            val verdict = EntityVerifier.verify("phone_number", raw, api = api)
            assertEquals("raw=$raw", "0900000001", api.entityCalls.single().value)
            assertEquals("raw=$raw", "CRITICAL", verdict.risk_level)
        }
    }
}
