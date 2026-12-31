package vn.edu.hcmus.smartguard.data.remote

import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.io.IOException
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.runBlocking
import okhttp3.MultipartBody
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.domain.LookupRequest
import vn.edu.hcmus.smartguard.domain.ProtectionMode
import vn.edu.hcmus.smartguard.domain.ReportTarget
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.ui.lookup.thumbnailSampleSize

class PostLookupTest {
    private class FakeEntityApi(
        private val entity: () -> VerificationDto? = { null },
        private val url: () -> UrlInspectDto? = { null },
        private val qr: () -> VietQrDataDto? = { null }
    ) : SmartGuardApiService {
        override suspend fun verifyEntity(body: VerifyEntityPayload) = ApiEnvelope(true, entity(), null)
        override suspend fun verifyUrl(body: UrlInspectPayload) = ApiEnvelope(true, url(), null)
        override suspend fun verifyVietQr(body: VietQrPayload) = ApiEnvelope(true, qr(), null)
        override suspend fun triggerSos(body: SosTriggerPayload): Map<String, Any> = error("unused")
        override suspend fun registerDevice(body: RegisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun unregisterDevice(body: UnregisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun getHistory(userId: String?, limit: Int): ApiEnvelope<List<Map<String, Any>>> = error("unused")
        override suspend fun keepAlive(): Map<String, Any> = error("unused")
    }

    private class FakePostApi(
        private val onPhash: (MultipartBody.Part) -> ApiEnvelope<ImagePhashDto> = {
            ApiEnvelope(true, ImagePhashDto("a1b2c3d4e5f60708"), null)
        },
        private val onPost: (VerifyPostPayload, String?) -> ApiEnvelope<VerificationDto> = { _, _ ->
            ApiEnvelope(true, null, null)
        }
    ) : PostApi {
        var lastPart: MultipartBody.Part? = null
        var lastPayload: VerifyPostPayload? = null
        var lastUserId: String? = null

        override suspend fun verifyImagePhash(image: MultipartBody.Part): ApiEnvelope<ImagePhashDto> {
            lastPart = image
            return onPhash(image)
        }

        override suspend fun verifyPost(body: VerifyPostPayload, userId: String?): ApiEnvelope<VerificationDto> {
            lastPayload = body
            lastUserId = userId
            return onPost(body, userId)
        }
    }

    private val sampleImage = PickedImage("image/jpeg", byteArrayOf(1, 2, 3, 4))

    private fun postDto(
        score: Double = 15.0,
        level: String = "CRITICAL",
        triggerSos: Boolean = true,
        message: String = "Thẩm định đa kênh bài đăng hoàn tất",
        patterns: List<String?>? = null,
        tactics: List<String?>? = listOf("DEPOSIT"),
        penalties: PenaltyBreakdownDto? = PenaltyBreakdownDto(40.0, 50.0, 20.0, 80.0),
        whatIf: List<String?>? = listOf("Bước 1: Đòi chuyển cọc giữ phòng"),
        entities: ExtractedEntitiesDto? = ExtractedEntitiesDto(
            phone_numbers = listOf("0987654321"),
            bank_accounts = listOf("1029384756"),
            urls = listOf("https://phongtro-giare.top")
        ),
        whitelisted: Boolean = false
    ) = VerificationDto(
        entity_type = "post_content",
        entity_value = "post_analysis",
        credit_score = score,
        risk_level = level,
        trigger_sos = triggerSos,
        graph_depth = 1,
        message = message,
        detected_patterns = patterns,
        is_whitelisted = whitelisted,
        detected_tactics = tactics,
        penalties = penalties,
        what_if_scenarios = whatIf,
        extracted_entities = entities
    )

    @Test
    fun lookupPostSendsPhashAndNeverExposesInternalPostAnalysisValue() = runBlocking {
        val posts = FakePostApi(onPost = { _, _ -> ApiEnvelope(true, postDto(), null) })
        val service = LookupService(FakeEntityApi(), posts)

        val content = "  Cho thuê phòng giá rẻ, chuyển cọc ngay STK 1029384756  "
        val outcome = service.lookupPost(content, sampleImage, "0912345678")

        assertTrue(posts.lastPart?.headers?.get("Content-Disposition").orEmpty().contains("name=\"image\""))
        assertEquals(VerifyPostPayload(content.trim(), listOf("a1b2c3d4e5f60708")), posts.lastPayload)
        assertEquals("0912345678", posts.lastUserId)

        assertEquals(content.trim(), outcome.subject)
        assertEquals(content.trim(), outcome.entity)
        assertTrue(outcome.dangerous)
        assertFalse(outcome.subject.contains("post_analysis"))
        assertFalse(outcome.entity.contains("post_analysis"))

        assertEquals(RiskTone.CRITICAL, outcome.risk.tone)
        assertEquals(listOf("Đòi chuyển cọc hoặc phí trước"), outcome.tactics)
        assertEquals("1029384756", outcome.graphKey)
        assertNull(outcome.reportTarget)
        assertNull(outcome.notice)
        assertEquals(4, outcome.detail.penalties.size)
        assertEquals(80, outcome.detail.penalties[3].score)
        assertEquals(listOf("Bước 1: Đòi chuyển cọc giữ phòng"), outcome.detail.whatIf)
        assertEquals("Thuê bao di động Viettel", outcome.detail.phoneMeta?.kind)
    }

    @Test
    fun lookupPostSendsTheChosenProtectionMode() = runBlocking {
        val posts = FakePostApi(onPost = { _, _ -> ApiEnvelope(true, postDto(), null) })
        val service = LookupService(FakeEntityApi(), posts)
        service.lookupPost("tin tuyen dung", sampleImage, null)
        assertEquals("STRICT", posts.lastPayload?.protection_mode)
        service.lookupPost("tin tuyen dung", sampleImage, null, ProtectionMode.RELAXED)
        assertEquals("RELAXED", posts.lastPayload?.protection_mode)
    }

    @Test
    fun lookupPostBlankUserIdIsSentAsNull() = runBlocking {
        val posts = FakePostApi(onPost = { _, _ -> ApiEnvelope(true, postDto(score = 60.0, level = "CAUTION", triggerSos = false), null) })
        LookupService(FakeEntityApi(), posts).lookupPost("tin tuyen dung", sampleImage, "   ")
        assertNull(posts.lastUserId)
    }

    @Test
    fun lookupPostFallsBackToTextAndSetsNoticeWhenImageFails() = runBlocking {
        val failures: List<(MultipartBody.Part) -> ApiEnvelope<ImagePhashDto>> = listOf(
            { throw IOException("boom") },
            { throw HttpException(Response.error<Any>(400, "{}".toResponseBody())) },
            { ApiEnvelope(true, null, null) },
            { ApiEnvelope(true, ImagePhashDto("   "), null) }
        )
        for (failPhash in failures) {
            val posts = FakePostApi(
                onPhash = failPhash,
                onPost = { _, _ -> ApiEnvelope(true, postDto(score = 40.0, level = "HIGH_RISK", triggerSos = false), null) }
            )
            val outcome = LookupService(FakeEntityApi(), posts).lookupPost("Cho thuê trọ", sampleImage, null)
            assertEquals(emptyList<String>(), posts.lastPayload?.image_hashes)
            assertEquals("Không đọc được ảnh nên chỉ kiểm tra phần chữ.", outcome.notice)
            assertEquals(RiskTone.HIGH_RISK, outcome.risk.tone)
            assertEquals("Cho thuê trọ", outcome.subject)
        }
    }

    @Test
    fun lookupPostReturnsUnverifiedWhenPostCallFailsOrReturnsIncompleteJson() = runBlocking {
        val brokenResponses: List<() -> ApiEnvelope<VerificationDto>> = listOf(
            { throw IOException("offline") },
            { throw HttpException(Response.error<Any>(500, "{}".toResponseBody())) },
            { ApiEnvelope(true, null, null) },
            { Gson().fromJson("""{"success":true,"data":{}}""", object : TypeToken<ApiEnvelope<VerificationDto>>() {}.type) },
            {
                Gson().fromJson(
                    """{"success":true,"data":{"risk_level":"SAFE"}}""",
                    object : TypeToken<ApiEnvelope<VerificationDto>>() {}.type
                )
            }
        )
        for (broken in brokenResponses) {
            val posts = FakePostApi(
                onPhash = { throw IOException("offline") },
                onPost = { _, _ -> broken() }
            )
            val outcome = LookupService(FakeEntityApi(), posts).lookupPost("Tin nhắn cần tra", sampleImage, null)
            assertEquals("Chưa xác thực được", outcome.risk.label)
            assertEquals("–", outcome.risk.score)
            assertFalse(outcome.dangerous)
            assertNull(outcome.graphKey)
            assertNull(outcome.reportTarget)
            assertNull(outcome.notice)
            assertTrue(outcome.detail.isEmpty)
            assertEquals("Tin nhắn cần tra", outcome.subject)
            assertEquals("Tin nhắn cần tra", outcome.entity)
        }
    }

    @Test
    fun lookupPostZeroScoreCriticalIsAcceptedAndUsesContentFallbackReason() = runBlocking {
        val posts = FakePostApi(
            onPost = { _, _ ->
                ApiEnvelope(
                    true,
                    postDto(score = 0.0, level = "CRITICAL", triggerSos = true, patterns = emptyList(), tactics = emptyList()),
                    null
                )
            }
        )
        val outcome = LookupService(FakeEntityApi(), posts).lookupPost("Nội dung nguy hiểm", sampleImage, null)
        assertEquals(RiskTone.CRITICAL, outcome.risk.tone)
        assertEquals("0", outcome.risk.score)
        assertEquals("Nội dung có nhiều dấu hiệu lừa đảo.", outcome.reason)
        assertTrue(outcome.dangerous)
    }

    @Test
    fun lookupPostNeverSwallowsCancellationException() = runBlocking {
        val cancelPhash = CancellationException("stop phash")
        try {
            LookupService(FakeEntityApi(), FakePostApi(onPhash = { throw cancelPhash }))
                .lookupPost("noi dung", sampleImage, null)
            fail("expected cancellation")
        } catch (e: CancellationException) {
            assertSame(cancelPhash, e)
        }

        val cancelPost = CancellationException("stop post")
        try {
            LookupService(FakeEntityApi(), FakePostApi(onPost = { _, _ -> throw cancelPost }))
                .lookupPost("noi dung", sampleImage, null)
            fail("expected cancellation")
        } catch (e: CancellationException) {
            assertSame(cancelPost, e)
        }
    }

    @Test
    fun lookupEntityPopulatesDetailGraphKeyAndReportTargetAccordingToWebRules() = runBlocking {
        val phoneVerdict = VerificationDto(
            entity_type = "phone_number",
            entity_value = "0987654321",
            credit_score = 40.0,
            risk_level = "HIGH_RISK",
            trigger_sos = false,
            graph_depth = 1,
            message = "Liên kết báo cáo",
            penalties = PenaltyBreakdownDto(graph_penalty = 60.0)
        )
        val phoneOutcome = LookupService(FakeEntityApi(entity = { phoneVerdict }))
            .lookup(LookupRequest.Entity("phone_number", "0987654321"), null)
        assertEquals("0987654321", phoneOutcome.graphKey)
        assertEquals(ReportTarget("phone_number", "0987654321"), phoneOutcome.reportTarget)
        assertEquals("Thuê bao di động Viettel", phoneOutcome.detail.phoneMeta?.kind)
        assertEquals(60, phoneOutcome.detail.penalties[0].score)

        val officialPhone = phoneVerdict.copy(credit_score = 100.0, risk_level = "SAFE", is_whitelisted = true, penalties = PenaltyBreakdownDto())
        val officialOutcome = LookupService(FakeEntityApi(entity = { officialPhone }))
            .lookup(LookupRequest.Entity("phone_number", "0987654321"), null)
        assertEquals("0987654321", officialOutcome.graphKey)
        assertNull(officialOutcome.reportTarget)
        assertTrue(officialOutcome.detail.penalties.isEmpty())

        val textWithPhoneOnly = VerificationDto(
            entity_type = "content_text",
            entity_value = "Gọi 0901234567",
            credit_score = 60.0,
            risk_level = "CAUTION",
            trigger_sos = false,
            graph_depth = 0,
            message = "Thận trọng",
            extracted_entities = ExtractedEntitiesDto(phone_numbers = listOf("0901234567"))
        )
        val textOutcome = LookupService(FakeEntityApi(entity = { textWithPhoneOnly }))
            .lookup(LookupRequest.Entity("content_text", "Gọi 0901234567"), null)
        assertEquals("0901234567", textOutcome.graphKey)
        assertNull(textOutcome.reportTarget)
        assertEquals("Thuê bao di động MobiFone", textOutcome.detail.phoneMeta?.kind)

        val offlinePhone = LookupService(FakeEntityApi(entity = { null }))
            .lookup(LookupRequest.Entity("phone_number", "0987654321"), null)
        assertNull(offlinePhone.graphKey)
        assertNull(offlinePhone.reportTarget)
        assertTrue(offlinePhone.detail.isEmpty)
    }

    @Test
    fun lookupVietQrPopulatesGraphKeyAndReportTargetExceptWhenOfficialOrUnverified() = runBlocking {
        val risky = LookupService(
            FakeEntityApi(qr = { VietQrDataDto("970436", "Vietcombank", "123456789", 500_000.0, "Coc", VietQrRiskDto(20.0, "CRITICAL", true)) })
        ).lookup(LookupRequest.VietQr("000201"))
        assertEquals("123456789", risky.graphKey)
        assertEquals(ReportTarget("bank_account", "123456789"), risky.reportTarget)

        val official = LookupService(
            FakeEntityApi(qr = { VietQrDataDto("970436", "Vietcombank", "123456789", null, null, VietQrRiskDto(100.0, "SAFE", false, true)) })
        ).lookup(LookupRequest.VietQr("000201"))
        assertEquals("123456789", official.graphKey)
        assertNull(official.reportTarget)

        val unverified = LookupService(
            FakeEntityApi(qr = { VietQrDataDto("970436", "Vietcombank", "123456789", null, null, null) })
        ).lookup(LookupRequest.VietQr("000201"))
        assertNull(unverified.graphKey)
        assertNull(unverified.reportTarget)

        val noAccount = LookupService(
            FakeEntityApi(qr = { VietQrDataDto("970436", "Vietcombank", null, null, null, null) })
        ).lookup(LookupRequest.VietQr("000201"))
        assertNull(noAccount.graphKey)
        assertNull(noAccount.reportTarget)
    }

    @Test
    fun thumbnailSampleSizeShrinksLargeBitmapsByPowersOfTwo() {
        assertEquals(1, thumbnailSampleSize(100, 100, 168))
        assertEquals(1, thumbnailSampleSize(0, 100, 168))
        assertEquals(8, thumbnailSampleSize(2560, 1920, 168))
        assertEquals(16, thumbnailSampleSize(4000, 3000, 100))
    }
}
