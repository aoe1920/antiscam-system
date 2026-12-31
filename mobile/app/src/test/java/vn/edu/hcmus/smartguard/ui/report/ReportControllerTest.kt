package vn.edu.hcmus.smartguard.ui.report

import java.io.IOException
import java.time.ZoneId
import java.util.Collections
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.DisputeStatusDto
import vn.edu.hcmus.smartguard.data.remote.DisputeSubmitDto
import vn.edu.hcmus.smartguard.data.remote.DisputeTrackPayload
import vn.edu.hcmus.smartguard.data.remote.ReportApi
import vn.edu.hcmus.smartguard.data.remote.ReportSubmitDto
import vn.edu.hcmus.smartguard.domain.DisputeDraft
import vn.edu.hcmus.smartguard.domain.DisputeField
import vn.edu.hcmus.smartguard.domain.IncidentType
import vn.edu.hcmus.smartguard.domain.ReportField
import vn.edu.hcmus.smartguard.domain.ReportTarget
import vn.edu.hcmus.smartguard.domain.ReportTargetType

class ReportControllerTest {
    private data class RecordedReportCall(
        val entityType: String,
        val entityTypeMedia: String?,
        val entityValue: String,
        val incidentType: String,
        val description: String,
        val evidenceHeader: String?
    )

    private data class RecordedDisputeCall(
        val reportId: String,
        val applicantName: String,
        val applicantPhone: String,
        val citizenId: String,
        val reason: String,
        val frontHeader: String?,
        val backHeader: String?,
        val bankHeader: String?
    )

    private class FakeReportApi : ReportApi {
        val reportCalls = mutableListOf<RecordedReportCall>()
        val disputeCalls = mutableListOf<RecordedDisputeCall>()
        var reportAnswer: CompletableDeferred<ApiEnvelope<ReportSubmitDto>> = CompletableDeferred()
        var disputeAnswer: CompletableDeferred<ApiEnvelope<DisputeSubmitDto>> = CompletableDeferred()

        override suspend fun submitReport(
            entityType: RequestBody,
            entityValue: RequestBody,
            incidentType: RequestBody,
            description: RequestBody,
            evidenceImage: MultipartBody.Part,
            lat: RequestBody?,
            lng: RequestBody?
        ): ApiEnvelope<ReportSubmitDto> {
            reportCalls += RecordedReportCall(
                entityType = entityType.readUtf8(),
                entityTypeMedia = entityType.contentType()?.let { "${it.type}/${it.subtype}" },
                entityValue = entityValue.readUtf8(),
                incidentType = incidentType.readUtf8(),
                description = description.readUtf8(),
                evidenceHeader = evidenceImage.headers?.get("Content-Disposition")
            )
            return reportAnswer.await()
        }

        override suspend fun submitDispute(
            reportId: RequestBody,
            applicantName: RequestBody,
            applicantPhone: RequestBody,
            citizenId: RequestBody,
            reason: RequestBody,
            citizenIdFront: MultipartBody.Part,
            citizenIdBack: MultipartBody.Part,
            bankConfirmation: MultipartBody.Part?
        ): ApiEnvelope<DisputeSubmitDto> {
            disputeCalls += RecordedDisputeCall(
                reportId = reportId.readUtf8(),
                applicantName = applicantName.readUtf8(),
                applicantPhone = applicantPhone.readUtf8(),
                citizenId = citizenId.readUtf8(),
                reason = reason.readUtf8(),
                frontHeader = citizenIdFront.headers?.get("Content-Disposition"),
                backHeader = citizenIdBack.headers?.get("Content-Disposition"),
                bankHeader = bankConfirmation?.headers?.get("Content-Disposition")
            )
            return disputeAnswer.await()
        }

        override suspend fun myDisputes(): ApiEnvelope<List<DisputeStatusDto>> =
            ApiEnvelope(true, emptyList(), null)

        override suspend fun trackDispute(body: DisputeTrackPayload): ApiEnvelope<DisputeStatusDto> =
            ApiEnvelope(true, DisputeStatusDto(dispute_id = body.dispute_id, status = "PROCESSING"), null)

        private fun RequestBody.readUtf8(): String {
            val buffer = Buffer()
            writeTo(buffer)
            return buffer.readUtf8()
        }
    }

    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Unconfined + CoroutineExceptionHandler { _, error -> uncaught += error }
    )
    private val api = FakeReportApi()
    private val vnZone = ZoneId.of("Asia/Ho_Chi_Minh")
    private val controller = ReportController(scope, api, vnZone)
    private val sampleImage = PickedImage("image/png", byteArrayOf(1, 2, 3, 4))

    private fun fillValidReport(target: ReportController = controller) {
        target.selectTargetType(ReportTargetType.PHONE_NUMBER)
        target.setTargetValue("+84 365 862 273")
        target.nextReportStep()
        target.selectIncident(IncidentType.DEPOSIT_SCAM)
        target.setDescription("  Tôi đã chuyển cọc 2 triệu đồng rồi bị chặn liên lạc ngay.  ")
        target.nextReportStep()
        target.setEvidence(sampleImage)
        target.setAgreed(true)
    }

    private fun fillValidDispute(target: ReportController = controller, reportId: String = "550e8400-e29b-41d4-a716-446655440000") {
        target.setDisputeReportId(reportId)
        target.setDisputeName("Nguyễn Văn A")
        target.setDisputePhone("+84 987 654 321")
        target.setDisputeCitizenId("0790 9900 1234")
        target.setDisputeReason("Đây là giao dịch hoàn toàn hợp pháp có biên lai đối chiếu")
        target.setDisputeFront(sampleImage)
        target.setDisputeBack(sampleImage)
    }

    private fun httpError(code: Int, body: String): HttpException =
        HttpException(Response.error<Any>(code, body.toResponseBody("application/json".toMediaType())))

    @After
    fun tearDown() {
        scope.cancel()
        assertEquals(emptyList<Throwable>(), uncaught.toList())
    }

    @Test
    fun completesThreeStepReportAndSendsNormalizedMultipartFields() {
        fillValidReport()
        assertEquals(2, controller.reportStep)

        controller.submitReport()
        assertTrue(controller.reportSubmitting)
        assertEquals(1, api.reportCalls.size)

        val call = api.reportCalls.single()
        assertEquals("phone_number", call.entityType)
        assertEquals("text/plain", call.entityTypeMedia)
        assertEquals("0365862273", call.entityValue)
        assertEquals("DEPOSIT_SCAM", call.incidentType)
        assertEquals("Tôi đã chuyển cọc 2 triệu đồng rồi bị chặn liên lạc ngay.", call.description)
        assertTrue(call.evidenceHeader.orEmpty().contains("name=\"evidence_image\""))

        api.reportAnswer.complete(ApiEnvelope(true, ReportSubmitDto(report_id = "rep_abc12345"), null))
        assertFalse(controller.reportSubmitting)
        assertEquals(ReportReceipt("rep_abc12345"), controller.reportReceipt)
        assertNull(controller.reportFailure)

        controller.resetReport()
        assertNull(controller.reportReceipt)
        assertEquals(0, controller.reportStep)
        assertEquals("", controller.reportDraft.targetValue)
    }

    @Test
    fun doubleTapSubmitReportCallsApiOnlyOnceEvenBeforeDispatcherRuns() {
        val queue = ArrayDeque<Runnable>()
        val mainLike = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) {
                queue += block
            }
        }
        val queuedScope = CoroutineScope(SupervisorJob() + mainLike)
        val queuedApi = FakeReportApi().apply {
            reportAnswer.complete(ApiEnvelope(true, ReportSubmitDto(report_id = "rep_once1234"), null))
        }
        val queuedController = ReportController(queuedScope, queuedApi, vnZone)
        fillValidReport(queuedController)

        queuedController.submitReport()
        queuedController.submitReport()
        queuedController.submitReport()
        assertTrue(queuedController.reportSubmitting)

        while (queue.isNotEmpty()) queue.removeFirst().run()
        assertEquals(1, queuedApi.reportCalls.size)
        assertFalse(queuedController.reportSubmitting)
        assertEquals("rep_once1234", queuedController.reportReceipt?.id)
        queuedScope.cancel()
    }

    @Test
    fun server400OnReportShowsExactMessageAndPreservesEnteredData() {
        fillValidReport()
        api.reportAnswer.completeExceptionally(
            httpError(400, """{"detail":{"code":"INVALID_IMAGE","message":"Không thể xử lý tệp ảnh bằng chứng"}}""")
        )

        controller.submitReport()

        assertFalse(controller.reportSubmitting)
        assertNull(controller.reportReceipt)
        assertEquals("Không thể xử lý tệp ảnh bằng chứng", controller.reportFailure)
        assertEquals("+84 365 862 273", controller.reportDraft.targetValue)
        assertEquals(IncidentType.DEPOSIT_SCAM, controller.reportDraft.incident)
        assertNotNull(controller.reportDraft.evidence)
        assertTrue(controller.reportDraft.agreed)
    }

    @Test
    fun missingReportIdInSuccessEnvelopeFallsBackToError() {
        fillValidReport()
        api.reportAnswer.complete(ApiEnvelope(true, ReportSubmitDto(report_id = null), null))

        controller.submitReport()

        assertNull(controller.reportReceipt)
        assertEquals(ReportController.REPORT_SUBMIT_FALLBACK, controller.reportFailure)
    }

    @Test
    fun prefillSetsTargetResetsToStepOneSwitchesTabAndIgnoresWhileSubmitting() {
        fillValidReport()
        api.reportAnswer.complete(ApiEnvelope(true, ReportSubmitDto(report_id = "rep_old12345"), null))
        controller.submitReport()
        assertNotNull(controller.reportReceipt)

        controller.selectSection(ReportSection.DISPUTE)
        controller.prefill(ReportTarget("domain", " https://gia-mao.vn "))
        assertEquals(ReportSection.REPORT, controller.section)
        assertEquals(0, controller.reportStep)
        assertEquals(ReportTargetType.DOMAIN, controller.reportDraft.targetType)
        assertEquals("https://gia-mao.vn", controller.reportDraft.targetValue)
        assertNull(controller.reportReceipt)

        controller.prefill(ReportTarget("unknown_type", "19038129401018"))
        assertEquals(ReportTargetType.BANK_ACCOUNT, controller.reportDraft.targetType)
        assertEquals("19038129401018", controller.reportDraft.targetValue)

        api.reportAnswer = CompletableDeferred()
        fillValidReport()
        controller.submitReport()
        assertTrue(controller.reportSubmitting)

        controller.prefill(ReportTarget("domain", "other.com"))
        assertEquals(ReportTargetType.PHONE_NUMBER, controller.reportDraft.targetType)
        assertEquals(2, controller.reportStep)
        api.reportAnswer.complete(ApiEnvelope(true, ReportSubmitDto(report_id = "rep_keep1234"), null))
        assertEquals("rep_keep1234", controller.reportReceipt?.id)
    }

    @Test
    fun disputeSuccessFormatsDeadlineClearsCitizenIdAndDoubleTapSendsOnce() {
        fillValidDispute()

        controller.submitDispute()
        controller.submitDispute()
        assertEquals(1, api.disputeCalls.size)
        assertTrue(controller.disputeSubmitting)

        api.disputeAnswer.complete(
            ApiEnvelope(
                true,
                DisputeSubmitDto(dispute_id = "dsp_12345678", deadline_at = "2026-12-15T10:05:00+00:00"),
                null
            )
        )

        assertFalse(controller.disputeSubmitting)
        assertEquals(DisputeReceipt("dsp_12345678", "17:05 Thứ Ba, 15/12"), controller.disputeReceipt)
        assertEquals(DisputeDraft(), controller.disputeDraft)
        assertEquals("", controller.disputeDraft.citizenId)
    }

    @Test
    fun disputeHandlesMalformedDeadlineAndServer400AndNetworkError() {
        fillValidDispute()
        api.disputeAnswer.complete(
            ApiEnvelope(
                true,
                DisputeSubmitDto(dispute_id = "dsp_bad_date", deadline_at = "not-a-date"),
                null
            )
        )
        controller.submitDispute()
        assertEquals(DisputeReceipt("dsp_bad_date", ""), controller.disputeReceipt)

        controller.resetDispute()
        fillValidDispute(reportId = "rep_missing1")
        api.disputeAnswer = CompletableDeferred<ApiEnvelope<DisputeSubmitDto>>().apply {
            completeExceptionally(
                httpError(400, """{"detail":{"code":"BAD_REQUEST","message":"Số CCCD không hợp lệ"}}""")
            )
        }
        controller.submitDispute()
        assertNull(controller.disputeReceipt)
        assertEquals("Số CCCD không hợp lệ", controller.disputeFailure)
        assertEquals("0790 9900 1234", controller.disputeDraft.citizenId)

        api.disputeAnswer = CompletableDeferred<ApiEnvelope<DisputeSubmitDto>>().apply {
            completeExceptionally(IOException("offline"))
        }
        controller.submitDispute()
        assertEquals(ApiError.NETWORK, controller.disputeFailure)
    }

    @Test
    fun validationPreventsNetworkCallAndSwitchingSectionsKeepsDrafts() {
        controller.nextReportStep()
        assertEquals(0, controller.reportStep)
        assertTrue(controller.reportErrors.containsKey(ReportField.TARGET_VALUE))

        controller.setTargetValue("1029384756")
        controller.nextReportStep()
        assertEquals(1, controller.reportStep)

        controller.selectSection(ReportSection.DISPUTE)
        controller.submitDispute()
        assertEquals(0, api.disputeCalls.size)
        assertEquals(DisputeField.entries.toSet() - DisputeField.BANK_CONFIRMATION, controller.disputeErrors.keys)

        controller.setDisputeReportId("rep_keep_001")
        controller.selectSection(ReportSection.REPORT)
        assertEquals(1, controller.reportStep)
        assertEquals("1029384756", controller.reportDraft.targetValue)

        controller.selectSection(ReportSection.DISPUTE)
        assertEquals("rep_keep_001", controller.disputeDraft.reportId)
    }

    @Test
    fun cancellationDuringSubmissionDoesNotSurfaceErrorOrCrash() {
        fillValidReport()
        controller.submitReport()
        assertTrue(controller.reportSubmitting)

        scope.cancel()
        assertFalse(controller.reportSubmitting)
        assertNull(controller.reportFailure)
        assertNull(controller.reportReceipt)
    }

    @Test
    fun evidencePickerErrorIsStoredAndClearedWhenImageSelected() {
        controller.setEvidenceError(PickedImage.UNREADABLE)
        assertEquals(PickedImage.UNREADABLE, controller.reportErrors[ReportField.EVIDENCE])

        controller.setEvidence(sampleImage)
        assertNull(controller.reportErrors[ReportField.EVIDENCE])
    }
}
