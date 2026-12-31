package vn.edu.hcmus.smartguard.ui.report

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.time.ZoneId
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.DisputeStatusDto
import vn.edu.hcmus.smartguard.data.remote.DisputeTrackPayload
import vn.edu.hcmus.smartguard.data.remote.ReportApi
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.plainTextPart
import vn.edu.hcmus.smartguard.domain.DisputeDraft
import vn.edu.hcmus.smartguard.domain.DisputeField
import vn.edu.hcmus.smartguard.domain.DisputeForm
import vn.edu.hcmus.smartguard.domain.IncidentType
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.ReportDraft
import vn.edu.hcmus.smartguard.domain.ReportField
import vn.edu.hcmus.smartguard.domain.ReportForm
import vn.edu.hcmus.smartguard.domain.ReportTarget
import vn.edu.hcmus.smartguard.domain.ReportTargetType
import vn.edu.hcmus.smartguard.util.runSuspendCatching

enum class ReportSection(val label: String) {
    REPORT("Tố cáo"),
    DISPUTE("Khiếu nại gỡ nhãn")
}

data class ReportReceipt(val id: String)

data class DisputeReceipt(val id: String, val deadline: String)

@Stable
class ReportController(
    private val scope: CoroutineScope,
    private val api: ReportApi = SmartGuardNetwork.accountService(ReportApi::class.java),
    private val zone: ZoneId = ZoneId.systemDefault()
) {
    var section by mutableStateOf(ReportSection.REPORT)
        private set

    var reportDraft by mutableStateOf(ReportForm.empty())
        private set
    var reportStep by mutableIntStateOf(0)
        private set
    var reportErrors by mutableStateOf<Map<ReportField, String>>(emptyMap())
        private set
    var reportSubmitting by mutableStateOf(false)
        private set
    var reportFailure by mutableStateOf<String?>(null)
        private set
    var reportReceipt by mutableStateOf<ReportReceipt?>(null)
        private set
    var reportLocation by mutableStateOf<LatLng?>(null)
        private set
    var reportLocationLabel by mutableStateOf<String?>(null)
        private set

    var disputeDraft by mutableStateOf(DisputeDraft())
        private set
    var disputeErrors by mutableStateOf<Map<DisputeField, String>>(emptyMap())
        private set
    var disputeSubmitting by mutableStateOf(false)
        private set
    var disputeFailure by mutableStateOf<String?>(null)
        private set
    var disputeReceipt by mutableStateOf<DisputeReceipt?>(null)
        private set

    var trackDisputeId by mutableStateOf("")
        private set
    var trackPhone by mutableStateOf("")
        private set
    var trackBusy by mutableStateOf(false)
        private set
    var trackError by mutableStateOf<String?>(null)
        private set
    var trackedDispute by mutableStateOf<DisputeStatusDto?>(null)
        private set
    var myDisputes by mutableStateOf<List<DisputeStatusDto>>(emptyList())
        private set
    var myDisputesError by mutableStateOf<String?>(null)
        private set

    private var reportGeneration = 0
    private var disputeGeneration = 0

    fun selectSection(next: ReportSection) {
        section = next
    }

    fun prefill(target: ReportTarget) {
        if (reportSubmitting) return
        reportGeneration++
        reportDraft = ReportForm.empty(
            targetType = ReportTargetType.fromApi(target.type),
            targetValue = target.value.trim()
        )
        reportStep = 0
        reportErrors = emptyMap()
        reportFailure = null
        reportReceipt = null
        section = ReportSection.REPORT
    }

    fun selectTargetType(type: ReportTargetType) {
        if (reportSubmitting) return
        reportDraft = reportDraft.copy(targetType = type)
        reportErrors = reportErrors - ReportField.TARGET_VALUE
        reportFailure = null
    }

    fun setTargetValue(value: String) {
        if (reportSubmitting) return
        reportDraft = reportDraft.copy(targetValue = value)
        reportErrors = reportErrors - ReportField.TARGET_VALUE
        reportFailure = null
    }

    fun selectIncident(incident: IncidentType) {
        if (reportSubmitting) return
        reportDraft = reportDraft.copy(incident = incident)
        reportErrors = reportErrors - ReportField.INCIDENT
        reportFailure = null
    }

    fun setDescription(value: String) {
        if (reportSubmitting) return
        reportDraft = reportDraft.copy(description = value)
        reportErrors = reportErrors - ReportField.DESCRIPTION
        reportFailure = null
    }

    fun setEvidence(image: PickedImage?) {
        if (reportSubmitting) return
        reportDraft = reportDraft.copy(evidence = image)
        reportErrors = reportErrors - ReportField.EVIDENCE
        reportFailure = null
    }

    fun setEvidenceError(message: String) {
        if (reportSubmitting) return
        reportErrors = reportErrors + (ReportField.EVIDENCE to message)
        reportFailure = null
    }

    fun setAgreed(agreed: Boolean) {
        if (reportSubmitting) return
        reportDraft = reportDraft.copy(agreed = agreed)
        reportErrors = reportErrors - ReportField.AGREED
        reportFailure = null
    }

    fun setReportLocation(coords: LatLng?, label: String?) {
        if (reportSubmitting) return
        reportLocation = coords?.takeIf { it.isValid() }
        reportLocationLabel = if (reportLocation != null) label else null
    }

    fun nextReportStep() {
        if (reportSubmitting || reportStep >= 2) return
        val errors = ReportForm.validateStep(reportStep, reportDraft)
        if (errors.isNotEmpty()) {
            reportErrors = errors
            return
        }
        reportErrors = emptyMap()
        reportFailure = null
        reportStep += 1
    }

    fun previousReportStep() {
        if (reportSubmitting) return
        reportErrors = emptyMap()
        reportFailure = null
        reportStep = (reportStep - 1).coerceAtLeast(0)
    }

    fun submitReport() {
        if (reportSubmitting) return
        val invalid = ReportForm.firstInvalidStep(reportDraft)
        if (invalid != null) {
            reportStep = invalid.first
            reportErrors = invalid.second
            return
        }
        val draft = reportDraft
        val normalizedValue = ReportForm.normalizeTarget(draft.targetType, draft.targetValue) ?: return
        val incident = draft.incident ?: return
        val evidence = draft.evidence ?: return
        reportErrors = emptyMap()
        reportFailure = null
        reportSubmitting = true
        val generation = ++reportGeneration
        scope.launch {
            try {
                val loc = reportLocation
                val result = runSuspendCatching {
                    api.submitReport(
                        entityType = plainTextPart(draft.targetType.apiValue),
                        entityValue = plainTextPart(normalizedValue),
                        incidentType = plainTextPart(incident.apiValue),
                        description = plainTextPart(draft.description.trim()),
                        evidenceImage = evidence.part("evidence_image"),
                        lat = loc?.let { plainTextPart(it.lat.toString()) },
                        lng = loc?.let { plainTextPart(it.lng.toString()) }
                    )
                }
                if (generation != reportGeneration) return@launch
                result.fold(
                    onSuccess = { envelope ->
                        val id = envelope.data?.report_id?.trim()?.takeIf { it.isNotEmpty() }
                        if (envelope.success && id != null) {
                            reportReceipt = ReportReceipt(id)
                        } else {
                            reportFailure = envelope.message?.trim()?.takeIf { it.isNotEmpty() }
                                ?: REPORT_SUBMIT_FALLBACK
                        }
                    },
                    onFailure = { error ->
                        reportFailure = ApiError.message(error, REPORT_SUBMIT_FALLBACK)
                    }
                )
            } finally {
                if (generation == reportGeneration) reportSubmitting = false
            }
        }
    }

    fun resetReport() {
        if (reportSubmitting) return
        reportGeneration++
        reportDraft = ReportForm.empty()
        reportLocation = null
        reportLocationLabel = null
        reportStep = 0
        reportErrors = emptyMap()
        reportFailure = null
        reportReceipt = null
    }

    fun setDisputeReportId(value: String) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(reportId = value)
        disputeErrors = disputeErrors - DisputeField.REPORT_ID
        disputeFailure = null
    }

    fun setDisputeName(value: String) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(name = value)
        disputeErrors = disputeErrors - DisputeField.NAME
        disputeFailure = null
    }

    fun setDisputePhone(value: String) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(phone = value)
        disputeErrors = disputeErrors - DisputeField.PHONE
        disputeFailure = null
    }

    fun setDisputeCitizenId(value: String) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(citizenId = value)
        disputeErrors = disputeErrors - DisputeField.CITIZEN_ID
        disputeFailure = null
    }

    fun setDisputeReason(value: String) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(reason = value)
        disputeErrors = disputeErrors - DisputeField.REASON
        disputeFailure = null
    }

    fun setDisputeFront(image: PickedImage?) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(frontImage = image)
        disputeErrors = disputeErrors - DisputeField.CITIZEN_ID_FRONT
        disputeFailure = null
    }

    fun setDisputeBack(image: PickedImage?) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(backImage = image)
        disputeErrors = disputeErrors - DisputeField.CITIZEN_ID_BACK
        disputeFailure = null
    }

    fun setDisputeBank(image: PickedImage?) {
        if (disputeSubmitting) return
        disputeDraft = disputeDraft.copy(bankImage = image)
        disputeErrors = disputeErrors - DisputeField.BANK_CONFIRMATION
        disputeFailure = null
    }

    fun setDisputeImageError(field: DisputeField, message: String) {
        if (disputeSubmitting) return
        disputeErrors = disputeErrors + (field to message)
        disputeFailure = null
    }

    fun editTrackDisputeId(value: String) {
        trackDisputeId = value
        trackError = null
    }

    fun editTrackPhone(value: String) {
        trackPhone = value
        trackError = null
    }

    fun trackDispute() {
        if (trackBusy) return
        val id = trackDisputeId.trim()
        val phone = PhoneValidator.normalize(trackPhone.trim())
        if (id.isEmpty() || phone.length < 9) {
            trackError = "Nhập đúng mã khiếu nại và số điện thoại đã gửi."
            return
        }
        trackError = null
        trackedDispute = null
        trackBusy = true
        scope.launch {
            try {
                runSuspendCatching { api.trackDispute(DisputeTrackPayload(id, phone)) }
                    .fold(
                        onSuccess = { env ->
                            if (env.success && env.data != null) trackedDispute = env.data
                            else trackError = env.message ?: "Không tìm thấy hồ sơ khiếu nại khớp."
                        },
                        onFailure = { err ->
                            trackError = ApiError.message(err, "Chưa tra cứu được trạng thái khiếu nại.")
                        }
                    )
            } finally {
                trackBusy = false
            }
        }
    }

    fun loadMyDisputes() {
        scope.launch {
            myDisputesError = null
            runSuspendCatching { api.myDisputes() }
                .onSuccess { env ->
                    if (env.success) myDisputes = env.data.orEmpty()
                }
                .onFailure {
                    myDisputesError = ApiError.message(it, "Chưa tải được danh sách khiếu nại.")
                }
        }
    }

    fun submitDispute() {
        if (disputeSubmitting) return
        val errors = DisputeForm.validate(disputeDraft)
        if (errors.isNotEmpty()) {
            disputeErrors = errors
            return
        }
        val payload = DisputeForm.toPayload(disputeDraft)
        val front = disputeDraft.frontImage ?: return
        val back = disputeDraft.backImage ?: return
        val bank = disputeDraft.bankImage
        disputeErrors = emptyMap()
        disputeFailure = null
        disputeSubmitting = true
        val generation = ++disputeGeneration
        scope.launch {
            try {
                val result = runSuspendCatching {
                    api.submitDispute(
                        reportId = plainTextPart(payload.report_id),
                        applicantName = plainTextPart(payload.applicant_name),
                        applicantPhone = plainTextPart(payload.applicant_phone),
                        citizenId = plainTextPart(payload.citizen_id),
                        reason = plainTextPart(payload.reason),
                        citizenIdFront = front.part("citizen_id_front"),
                        citizenIdBack = back.part("citizen_id_back"),
                        bankConfirmation = bank?.part("bank_confirmation")
                    )
                }
                if (generation != disputeGeneration) return@launch
                result.fold(
                    onSuccess = { envelope ->
                        val id = envelope.data?.dispute_id?.trim()?.takeIf { it.isNotEmpty() }
                        if (envelope.success && id != null) {
                            val deadline = DisputeForm.formatDeadline(envelope.data.deadline_at, zone)
                            disputeReceipt = DisputeReceipt(id = id, deadline = deadline)
                            trackDisputeId = id
                            trackPhone = payload.applicant_phone
                            disputeDraft = DisputeDraft()
                        } else {
                            disputeFailure = envelope.message?.trim()?.takeIf { it.isNotEmpty() }
                                ?: DISPUTE_SUBMIT_FALLBACK
                        }
                    },
                    onFailure = { error ->
                        disputeFailure = ApiError.message(error, DISPUTE_SUBMIT_FALLBACK)
                    }
                )
            } finally {
                if (generation == disputeGeneration) disputeSubmitting = false
            }
        }
    }

    fun resetDispute() {
        if (disputeSubmitting) return
        disputeGeneration++
        disputeDraft = DisputeDraft()
        disputeReceipt = null
        disputeErrors = emptyMap()
        disputeFailure = null
    }

    companion object {
        const val REPORT_SUBMIT_FALLBACK = "Gửi tố cáo không thành công, dữ liệu bạn nhập vẫn còn. Thử lại sau ít phút."
        const val DISPUTE_SUBMIT_FALLBACK = "Gửi khiếu nại không thành công. Thử lại sau ít phút."
    }
}
