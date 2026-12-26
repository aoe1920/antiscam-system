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
import vn.edu.hcmus.smartguard.alert.AlertOverlayState
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.data.local.DayStatsStore
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.ConfirmGuardianPayload
import vn.edu.hcmus.smartguard.data.remote.LinkGuardianPayload
import vn.edu.hcmus.smartguard.data.remote.LookupOutcome
import vn.edu.hcmus.smartguard.data.remote.LookupService
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.GuardianOutcome
import vn.edu.hcmus.smartguard.domain.HistoryEntry
import vn.edu.hcmus.smartguard.domain.LookupInput
import vn.edu.hcmus.smartguard.domain.LookupMode
import vn.edu.hcmus.smartguard.domain.LookupRequest
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.SosSender
import vn.edu.hcmus.smartguard.domain.SosStatus
import vn.edu.hcmus.smartguard.util.runSuspendCatching

private val sosSender by lazy {
    SosSender(CoroutineScope(SupervisorJob() + Dispatchers.Main)) { SmartGuardNetwork.sosApi.triggerSos(it) }
}

sealed interface HistoryState {
    data object NeedPhone : HistoryState
    data object Loading : HistoryState
    data object Failed : HistoryState
    data class Ready(val entries: List<HistoryEntry>) : HistoryState
}

@Stable
class HomeController(private val context: Context, private val scope: CoroutineScope) {
    private val lookups = LookupService()
    private val drafts = mutableStateMapOf<LookupMode, String>()

    var mode by mutableStateOf(LookupMode.TEXT)
        private set
    var userPhone by mutableStateOf(UserPrefs.getUserPhone(context).orEmpty())
    var guardianPhone by mutableStateOf("")
    var protectedPhone by mutableStateOf("")

    var statusText by mutableStateOf<String?>(null)
        private set
    var loading by mutableStateOf(false)
        private set
    var inputError by mutableStateOf<String?>(null)
        private set
    var banner by mutableStateOf(AlertOverlayState.latestBannerMessage)
        private set
    var result by mutableStateOf<LookupOutcome?>(null)
        private set
    var history by mutableStateOf<HistoryState>(HistoryState.Loading)
        private set

    var postImage by mutableStateOf<PickedImage?>(null)
        private set

    val query: String get() = drafts[mode].orEmpty()
    val sosEntity: String get() = result?.entity ?: query.trim()
    val sos: StateFlow<SosStatus> = sosSender.status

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

    fun refreshBanner() {
        banner = AlertOverlayState.latestBannerMessage
    }

    fun dismissBanner() {
        AlertOverlayState.latestBannerMessage = null
        banner = null
    }

    fun clearStatus() {
        statusText = null
    }

    fun clearSosResult() = sosSender.clearResult()

    fun sendSos() = sosSender.send(UserPrefs.getUserPhone(context), sosEntity, LocationHelper.lastKnown(context))

    fun lookup() {
        when (val request = LookupInput.resolve(mode, query)) {
            is LookupRequest.Invalid -> {
                result = null
                inputError = request.message
            }
            is LookupRequest.Entity -> {
                val me = UserPrefs.getUserPhone(context)
                val image = postImage.takeIf { mode == LookupMode.TEXT }
                showResult { if (image == null) lookups.lookup(request, me) else lookups.lookupPost(query, image, me) }
            }
            is LookupRequest.VietQr -> showResult { lookups.lookup(request) }
        }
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
        outcome.alert?.let {
            RedAlertOverlayManager.show(context, it.entity, it.creditScore, it.reason)
            refreshBanner()
        }
    }

    fun adoptPhone(phone: String) {
        if (UserPrefs.getUserPhone(context) != null || !PhoneValidator.isValid(phone)) return
        userPhone = phone
        storeMyPhone()
    }

    fun saveMyPhone() {
        if (!PhoneValidator.isValid(userPhone)) {
            statusText = GuardianOutcome.INVALID_PHONE
            return
        }
        storeMyPhone()
        statusText = "Đã lưu SĐT của bạn."
    }

    fun inviteGuardian() {
        if (!PhoneValidator.isValid(userPhone) || !PhoneValidator.isValid(guardianPhone)) {
            statusText = GuardianOutcome.INVALID_PHONE
            return
        }
        val me = PhoneValidator.normalize(userPhone)
        val guardian = PhoneValidator.normalize(guardianPhone)
        if (me == guardian) {
            statusText = GuardianOutcome.SELF
            return
        }
        storeMyPhone()
        runAction {
            statusText = runSuspendCatching {
                SmartGuardNetwork.api.linkGuardian(
                    LinkGuardianPayload(user_phone = me, guardian_phone = guardian, relationship = "Người thân gia đình")
                )
            }.fold({ "Đã gửi lời mời bảo hộ tới $guardianPhone." }, GuardianOutcome::fromError)
        }
    }

    fun confirmProtected() {
        val me = UserPrefs.getUserPhone(context)
        if (me == null) {
            statusText = "Hãy lưu SĐT của bạn trước."
            return
        }
        if (!PhoneValidator.isValid(protectedPhone)) {
            statusText = GuardianOutcome.INVALID_PHONE
            return
        }
        runAction {
            statusText = runSuspendCatching {
                SmartGuardNetwork.api.confirmGuardian(
                    ConfirmGuardianPayload(user_phone = PhoneValidator.normalize(protectedPhone), guardian_phone = me)
                )
            }.fold({ "Đã xác nhận bảo hộ cho $protectedPhone." }, GuardianOutcome::fromError)
        }
    }

    fun loadHistory() {
        val me = UserPrefs.getUserPhone(context)
        if (me == null) {
            history = HistoryState.NeedPhone
            return
        }
        history = HistoryState.Loading
        scope.launch {
            history = runSuspendCatching {
                HistoryState.Ready(SmartGuardNetwork.api.getHistory(userId = me).data.orEmpty().map { HistoryEntry.from(it) })
            }.getOrDefault(HistoryState.Failed)
        }
    }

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
