package vn.edu.hcmus.smartguard.ui.home

import android.content.Context
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.device.OnDeviceImageReader
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.data.local.DayStatsStore
import vn.edu.hcmus.smartguard.data.local.ProtectionStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.LookupOutcome
import vn.edu.hcmus.smartguard.data.remote.LookupService
import vn.edu.hcmus.smartguard.data.remote.PostApi
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AccountPhone
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.LookupInput
import vn.edu.hcmus.smartguard.domain.LookupMode
import vn.edu.hcmus.smartguard.domain.LookupRequest
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.ProtectionMode
import vn.edu.hcmus.smartguard.domain.QrClassifier
import vn.edu.hcmus.smartguard.domain.QrKind
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.SosSender
import vn.edu.hcmus.smartguard.domain.SosStatus
import vn.edu.hcmus.smartguard.util.runSuspendCatching
import kotlin.math.roundToInt

private val sosSender by lazy {
    SosSender(CoroutineScope(SupervisorJob() + Dispatchers.Main)) { payload ->
        SmartGuardNetwork.ownerSosApi.call(payload.user_id) { it.triggerSos(payload) }
    }
}

@Stable
class HomeController(private val context: Context, private val scope: CoroutineScope) {
    private val lookups = LookupService()
    private val drafts = mutableStateMapOf<LookupMode, String>()

    var mode by mutableStateOf(LookupMode.TEXT)
        private set
    var userPhone by mutableStateOf(UserPrefs.getUserPhone(context).orEmpty())
        private set

    var statusText by mutableStateOf<String?>(null)
        private set
    var loading by mutableStateOf(false)
        private set
    var inputError by mutableStateOf<String?>(null)
        private set
    var result by mutableStateOf<LookupOutcome?>(null)
        private set

    var postImage by mutableStateOf<PickedImage?>(null)
        private set

    val protection: StateFlow<ProtectionMode> = ProtectionStore.mode
    val query: String get() = drafts[mode].orEmpty()
    private val sosEntity: String get() = result?.entity ?: query.trim()
    val sos: StateFlow<SosStatus> = sosSender.status

    private val feed = HistoryFeed(scope) { me ->
        SmartGuardNetwork.ownerApi.call(me) { it.getHistory(userId = me) }.data.orEmpty()
    }
    val history: HistoryState get() = feed.state
    val accountToday: DayStats? get() = feed.today
    val countOnThisPhone: Boolean get() = feed.today == null && feed.state != HistoryState.Loading

    fun edit(text: String) {
        if (text != query) result = null
        drafts[mode] = text
        inputError = null
    }

    fun selectMode(next: LookupMode) {
        if (next == mode) return
        mode = next
        inputError = null
        result = null
    }

    fun chooseProtection(next: ProtectionMode) {
        if (next == protection.value) return
        ProtectionStore.choose(next)
        if (mode == LookupMode.TEXT) result = null
    }

    fun attachImage(image: PickedImage) {
        postImage = image
        inputError = null
        result = null
    }

    fun removeImage() {
        postImage = null
        inputError = null
        result = null
    }

    fun rejectImage(message: String) {
        inputError = message
    }

    fun clearStatus() {
        statusText = null
    }

    fun clearSosResult() = sosSender.clearResult()

    fun sendSos(aboutLookup: Boolean) =
        sosSender.send(UserPrefs.getUserPhone(context), if (aboutLookup) sosEntity else "", LocationHelper.lastKnown(context))

    fun lookup() {
        val me = UserPrefs.getUserPhone(context)
        val level = protection.value
        val image = postImage.takeIf { mode == LookupMode.TEXT }

        if (mode == LookupMode.TEXT && query.isBlank() && image != null) {
            showResult { lookupImageOnly(image, me, level) }
            return
        }

        if (mode == LookupMode.QR) {
            val rawQr = query.trim()
            if (rawQr.isEmpty()) {
                result = null
                inputError = "Hãy quét mã hoặc dán chuỗi trong mã QR."
                return
            }
            showResult { lookupClassifiedQr(rawQr, me, level) }
            return
        }

        when (val request = LookupInput.resolve(mode, query)) {
            is LookupRequest.Invalid -> {
                result = null
                inputError = request.message
            }
            is LookupRequest.Entity -> {
                showResult {
                    if (image == null) lookups.lookup(request, me, level) else lookups.lookupPost(query, image, me, level)
                }
            }
            is LookupRequest.VietQr -> showResult { lookups.lookup(request, me) }
        }
    }

    private suspend fun lookupClassifiedQr(rawQr: String, userId: String?, protection: ProtectionMode): LookupOutcome {
        val classified = QrClassifier.classify(rawQr)
        return when (classified.kind) {
            QrKind.VIETQR -> lookups.lookup(LookupRequest.VietQr(classified.rawPayload), userId)
            QrKind.UNSUPPORTED -> LookupOutcome(
                subject = "Mã QR không phải giao dịch/link",
                risk = RiskDisplay.UNVERIFIED,
                reason = classified.explanation ?: "Không thể kiểm tra loại mã QR này.",
                entity = "qr_unsupported",
                dangerous = false
            )
            QrKind.GROUP_INVITE -> {
                val url = classified.normalizedUrl ?: classified.rawPayload
                val base = lookups.lookup(LookupRequest.Entity("domain", url), userId, protection)
                val warn = classified.groupWarning.orEmpty()
                base.copy(
                    reason = if (base.reason.isBlank()) warn else "$warn\n${base.reason}",
                    notice = warn
                )
            }
            QrKind.LINK -> {
                val url = classified.normalizedUrl ?: classified.rawPayload
                lookups.lookup(LookupRequest.Entity("domain", url), userId, protection)
            }
            QrKind.TEXT -> lookups.lookup(LookupRequest.Entity("content_text", classified.rawPayload), userId, protection)
        }
    }

    private suspend fun lookupImageOnly(image: PickedImage, userId: String?, protection: ProtectionMode): LookupOutcome {
        val local = OnDeviceImageReader.read(image)
        val phashMatch = runSuspendCatching {
            PostApi.default.verifyImagePhash(image.part("image")).data
        }.getOrNull()
        val duplicate = phashMatch?.is_duplicate_scam_image == true
        val simPercent = phashMatch?.min_hamming_distance?.let { dist ->
            ((1.0 - dist.coerceIn(0, 64) / 64.0) * 100.0).roundToInt()
        }
        val dupNote = if (duplicate) {
            "Ảnh trùng kho lừa đảo${simPercent?.let { " (độ giống $it%)" }.orEmpty()}."
        } else {
            null
        }

        if (!local.qrPayload.isNullOrBlank()) {
            val qrOutcome = lookupClassifiedQr(local.qrPayload, userId, protection)
            return applyDuplicateIfAny(qrOutcome, duplicate, dupNote)
        }

        if (local.text.isNotBlank()) {
            // Put extracted text in the box so users can correct misread characters and re-check.
            drafts[LookupMode.TEXT] = local.text
            val postOutcome = lookups.lookupPost(local.text, image, userId, protection)
            val editHint = "Đã đọc chữ từ ảnh ngay trên máy. Sửa nếu chưa đúng rồi bấm Kiểm tra lại."
            return applyDuplicateIfAny(postOutcome.copy(notice = listOfNotNull(dupNote, editHint).joinToString(" ")), duplicate, dupNote)
        }

        if (duplicate) {
            return LookupOutcome(
                subject = "Ảnh đã gửi",
                risk = RiskDisplay.of("CRITICAL", 10.0, false),
                reason = dupNote ?: "Ảnh trùng khớp tang vật lừa đảo đã xác nhận.",
                dangerous = true,
                entity = phashMatch?.calculated_phash ?: "duplicate_image",
                notice = dupNote
            )
        }

        return LookupOutcome(
            subject = "Ảnh đã gửi",
            risk = RiskDisplay.UNVERIFIED,
            reason = "Chưa đọc được chữ hoặc mã QR trong ảnh này. Hãy chọn ảnh rõ nét hơn hoặc gõ nội dung cần kiểm tra.",
            dangerous = false,
            entity = "unreadable_image"
        )
    }

    private fun applyDuplicateIfAny(outcome: LookupOutcome, duplicate: Boolean, dupNote: String?): LookupOutcome {
        if (!duplicate || dupNote == null) return outcome
        val forcedRisk = if (outcome.dangerous) outcome.risk else RiskDisplay.of("CRITICAL", 15.0, false)
        return outcome.copy(
            risk = forcedRisk,
            dangerous = true,
            reason = "$dupNote ${outcome.reason}".trim(),
            notice = listOfNotNull(dupNote, outcome.notice).distinct().joinToString(" ")
        )
    }

    fun onQrScanned(rawQr: String) {
        selectMode(LookupMode.QR)
        edit(rawQr)
        lookup()
    }

    private fun showResult(find: suspend () -> LookupOutcome) = runAction {
        result = null
        inputError = null
        val outcome = find()
        result = outcome
        DayStatsStore.record(context, outcome.risk)
    }

    fun editUserPhone(text: String) {
        userPhone = text
    }

    fun followAccount(phone: String?) {
        val next = AccountPhone.toSave(UserPrefs.getUserPhone(context), phone) ?: return
        userPhone = next
        storeMyPhone()
    }

    fun saveMyPhone() {
        if (!PhoneValidator.isValid(userPhone)) {
            statusText = "SĐT không hợp lệ. Nhập số di động Việt Nam gồm 10 chữ số."
            return
        }
        storeMyPhone()
        statusText = "Đã lưu SĐT của bạn."
    }

    fun pollHistory() = feed.poll(signedInPhone())

    fun reloadHistory() = feed.reload(signedInPhone())

    fun retryHistory() = feed.retry(signedInPhone())

    private fun signedInPhone(): String? = AccountPhone.of(SessionStore.session.value)

    private fun storeMyPhone() {
        UserPrefs.setUserPhone(context, userPhone)
        DeviceRegistrar.sync(context)
    }

    private fun runAction(block: suspend () -> Unit) {
        loading = true
        statusText = null
        scope.launch {
            try {
                runSuspendCatching { block() }.onFailure { statusText = "Có lỗi khi xử lý. Thử lại sau ít phút." }
            } finally {
                loading = false
            }
        }
    }
}
