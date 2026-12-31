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
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.data.local.DayStatsStore
import vn.edu.hcmus.smartguard.data.local.ProtectionStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.LookupOutcome
import vn.edu.hcmus.smartguard.data.remote.LookupService
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AccountPhone
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.LookupInput
import vn.edu.hcmus.smartguard.domain.LookupMode
import vn.edu.hcmus.smartguard.domain.LookupRequest
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.ProtectionMode
import vn.edu.hcmus.smartguard.domain.SosSender
import vn.edu.hcmus.smartguard.domain.SosStatus
import vn.edu.hcmus.smartguard.util.runSuspendCatching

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
        when (val request = LookupInput.resolve(mode, query)) {
            is LookupRequest.Invalid -> {
                result = null
                inputError = request.message
            }
            is LookupRequest.Entity -> {
                val me = UserPrefs.getUserPhone(context)
                val image = postImage.takeIf { mode == LookupMode.TEXT }
                val level = protection.value
                showResult {
                    if (image == null) lookups.lookup(request, me, level) else lookups.lookupPost(query, image, me, level)
                }
            }
            is LookupRequest.VietQr -> showResult { lookups.lookup(request, UserPrefs.getUserPhone(context)) }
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
