package vn.edu.hcmus.smartguard.ui.family

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.local.AlertSeen
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.FamilyApi
import vn.edu.hcmus.smartguard.data.remote.FamilyCodeDto
import vn.edu.hcmus.smartguard.data.remote.FamilyHistoryAccessPayload
import vn.edu.hcmus.smartguard.data.remote.FamilyInviteByCodePayload
import vn.edu.hcmus.smartguard.data.remote.FamilyLeavePayload
import vn.edu.hcmus.smartguard.data.remote.FamilyMemberPayload
import vn.edu.hcmus.smartguard.data.remote.FamilyMutePayload
import vn.edu.hcmus.smartguard.data.remote.FamilyPhonePayload
import vn.edu.hcmus.smartguard.data.remote.FamilyRespondPayload
import vn.edu.hcmus.smartguard.data.remote.FamilySharedHistoryItemDto
import vn.edu.hcmus.smartguard.data.remote.OldLinkApi
import vn.edu.hcmus.smartguard.data.remote.OldLinksDto
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.FamilyAlert
import vn.edu.hcmus.smartguard.domain.FamilyInvite
import vn.edu.hcmus.smartguard.domain.FamilyInviteErrors
import vn.edu.hcmus.smartguard.domain.FamilyMember
import vn.edu.hcmus.smartguard.domain.FamilyRules
import vn.edu.hcmus.smartguard.domain.FamilyView
import vn.edu.hcmus.smartguard.domain.OldLinks
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.util.runSuspendCatching

sealed interface FamilyLoad {
    data object Loading : FamilyLoad
    data class Failed(val message: String) : FamilyLoad
    data class Ready(val view: FamilyView) : FamilyLoad
}

sealed interface AlertLoad {
    data object Loading : AlertLoad
    data object Failed : AlertLoad
    data class Ready(val alerts: List<FamilyAlert>) : AlertLoad
}

data class FamilyNotice(val text: String, val error: Boolean = false)

enum class FamilyPanel { NONE, INVITE, LEAVE }

@Stable
class FamilyController(
    private val scope: CoroutineScope,
    private val seen: AlertSeen,
    private val api: FamilyApi = SmartGuardNetwork.accountService(FamilyApi::class.java),
    private val oldLinkApi: OldLinkApi = SmartGuardNetwork.accountService(OldLinkApi::class.java)
) {
    var phone by mutableStateOf<String?>(null)
        private set
    var load by mutableStateOf<FamilyLoad>(FamilyLoad.Loading)
        private set
    var alerts by mutableStateOf<AlertLoad>(AlertLoad.Loading)
        private set
    var unread by mutableIntStateOf(0)
        private set
    var notice by mutableStateOf<FamilyNotice?>(null)
        private set
    var panel by mutableStateOf(FamilyPanel.NONE)
        private set
    var sentTo by mutableStateOf<String?>(null)
        private set
    var draft by mutableStateOf("")
        private set
    var draftError by mutableStateOf<String?>(null)
        private set
    var asking by mutableStateOf<String?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var myCode by mutableStateOf<FamilyCodeDto?>(null)
        private set
    var myCodeError by mutableStateOf<String?>(null)
        private set
    var myCodeBusy by mutableStateOf(false)
        private set
    var historyOwner by mutableStateOf<FamilyMember?>(null)
        private set
    var sharedHistory by mutableStateOf<List<FamilySharedHistoryItemDto>>(emptyList())
        private set
    var sharedHistoryError by mutableStateOf<String?>(null)
        private set
    var sharedHistoryBusy by mutableStateOf(false)
        private set

    private var oldLinks by mutableStateOf<OldLinksDto?>(null)
    private var viewJob: Job? = null
    private var oldLinkJob: Job? = null
    private var alertJob: Job? = null
    private var reading = false

    val view: FamilyView?
        get() = (load as? FamilyLoad.Ready)?.view

    val oldLinkNotes: List<String>
        get() = view?.let { OldLinks.notes(oldLinks, it.family) }.orEmpty()

    fun follow(next: String?) {
        if (next == phone) return
        viewJob?.cancel()
        alertJob?.cancel()
        oldLinkJob?.cancel()
        phone = next
        oldLinks = null
        load = FamilyLoad.Loading
        alerts = AlertLoad.Loading
        unread = 0
        busy = false
        notice = null
        closePanel()
        asking = null
        draft = ""
        if (next != null) refresh()
    }

    fun refresh() {
        val me = phone ?: return
        viewJob?.cancel()
        viewJob = scope.launch { fetchView(me) }
        oldLinkJob?.cancel()
        oldLinkJob = scope.launch { fetchOldLinks(me) }
        refreshAlerts()
    }

    fun poll() {
        val me = phone ?: return
        if (!busy && viewJob?.isActive != true) viewJob = scope.launch { fetchView(me, quiet = true) }
        refreshAlerts()
    }

    fun refreshAlerts() {
        val me = phone ?: return
        if (alertJob?.isActive == true) return
        alertJob = scope.launch { fetchAlerts(me) }
    }

    fun openAlerts() {
        reading = true
        if (alerts is AlertLoad.Failed) refreshAlerts() else markSeen()
    }

    fun closeAlerts() {
        reading = false
    }

    fun openInvite() {
        sentTo = null
        draftError = null
        panel = FamilyPanel.INVITE
    }

    fun openLeave() {
        sentTo = null
        panel = FamilyPanel.LEAVE
    }

    fun closePanel() {
        panel = FamilyPanel.NONE
        sentTo = null
        draftError = null
    }

    fun editDraft(text: String) {
        draft = text
        draftError = null
    }

    fun ask(member: FamilyMember?) {
        asking = member?.phone
    }

    fun invite() {
        val me = phone ?: return
        if (busy) return
        val problem = FamilyRules.checkInvite(draft, me, view?.family)
        if (problem != null) {
            draftError = problem
            return
        }
        val target = PhoneValidator.normalize(draft.trim())
        notice = null
        run(me) {
            runSuspendCatching { api.invite(FamilyMemberPayload(me, target)).requireSuccess() }
                .onSuccess {
                    if (me != phone) return@onSuccess
                    draft = ""
                    sentTo = target
                    fetchView(me)
                }
                .onFailure { if (me == phone) draftError = ApiError.message(it, "Gửi lời mời không thành công.") }
        }
    }

    fun respond(invite: FamilyInvite, accept: Boolean) = act(
        done = if (accept) "Bạn đã vào gia đình của ${invite.inviter}." else "Đã từ chối lời mời.",
        failed = if (accept) "Chưa vào được gia đình." else "Chưa từ chối được lời mời."
    ) { me -> api.respond(FamilyRespondPayload(me, invite.familyId, accept)) }

    fun leave() = act("Bạn đã rời gia đình.", "Chưa rời được gia đình.", after = ::closePanel) { me ->
        api.leave(FamilyLeavePayload(me))
    }

    fun mute(member: FamilyMember, muted: Boolean) = act(
        done = if (muted) "Đã tắt thông báo từ ${member.title}." else "Đã bật lại thông báo từ ${member.title}.",
        failed = "Chưa đổi được cài đặt thông báo."
    ) { me -> api.mute(FamilyMutePayload(me, member.phone, muted)) }

    fun remove(member: FamilyMember) = act(
        done = if (member.active) "Đã mời ${member.title} ra khỏi gia đình." else "Đã rút lời mời gửi ${member.title}.",
        failed = "Chưa thực hiện được.",
        after = { asking = null }
    ) { me -> api.remove(FamilyMemberPayload(me, member.phone)) }

    fun generateMyCode() {
        val me = phone ?: return
        if (myCodeBusy) return
        myCodeBusy = true
        myCodeError = null
        scope.launch {
            try {
                runSuspendCatching { api.myCode(FamilyPhonePayload(me)).requireSuccess() }
                    .onSuccess { if (me == phone) myCode = it.data }
                    .onFailure {
                        if (me == phone) {
                            myCodeError = FamilyInviteErrors.messageFor(it, "Chưa tạo được mã QR. Thử lại sau.")
                        }
                    }
            } finally {
                if (me == phone) myCodeBusy = false
            }
        }
    }

    fun clearMyCode() {
        myCode = null
        myCodeError = null
    }

    fun inviteByCode(rawCode: String) {
        val me = phone ?: return
        val code = rawCode.trim()
        if (code.isEmpty()) {
            notice = FamilyNotice("Mã này không phải mã mời gia đình SmartGuard.", error = true)
            return
        }
        if (busy) return
        notice = null
        run(me) {
            runSuspendCatching { api.inviteByCode(FamilyInviteByCodePayload(me, code)).requireSuccess() }
                .onSuccess {
                    if (me != phone) return@onSuccess
                    notice = FamilyNotice("Đã gửi lời mời từ mã QR. Chờ người thân bấm đồng ý.")
                    fetchView(me)
                }
                .onFailure {
                    if (me == phone) {
                        notice = FamilyNotice(FamilyInviteErrors.messageFor(it), error = true)
                    }
                }
        }
    }

    fun setHistoryAccess(member: FamilyMember, allowed: Boolean) = act(
        done = if (allowed) {
            "Đã cho phép ${member.title} xem cảnh báo nguy hiểm của bạn."
        } else {
            "Đã tắt quyền xem lịch sử của ${member.title}."
        },
        failed = "Chưa đổi được quyền xem lịch sử."
    ) { me -> api.setHistoryAccess(FamilyHistoryAccessPayload(me, member.phone, allowed)) }

    fun openSharedHistory(member: FamilyMember) {
        val me = phone ?: return
        historyOwner = member
        sharedHistory = emptyList()
        sharedHistoryError = null
        sharedHistoryBusy = true
        scope.launch {
            try {
                runSuspendCatching { api.sharedHistory(me, member.phone).requireSuccess() }
                    .onSuccess {
                        if (me == phone && historyOwner?.phone == member.phone) {
                            sharedHistory = it.data?.items.orEmpty().filterNotNull()
                        }
                    }
                    .onFailure {
                        if (me == phone && historyOwner?.phone == member.phone) {
                            sharedHistoryError = FamilyInviteErrors.messageFor(it, "Chưa tải được lịch sử cảnh báo.")
                        }
                    }
            } finally {
                if (me == phone && historyOwner?.phone == member.phone) sharedHistoryBusy = false
            }
        }
    }

    fun closeSharedHistory() {
        historyOwner = null
        sharedHistory = emptyList()
        sharedHistoryError = null
    }

    private fun act(done: String, failed: String, after: () -> Unit = {}, job: suspend (String) -> ApiEnvelope<*>) {
        val me = phone ?: return
        if (busy) return
        notice = null
        run(me) {
            runSuspendCatching { job(me).requireSuccess() }
                .onSuccess {
                    if (me != phone) return@onSuccess
                    notice = FamilyNotice(done)
                    after()
                    fetchView(me)
                }
                .onFailure { if (me == phone) notice = FamilyNotice(ApiError.message(it, failed), error = true) }
        }
    }

    private fun run(me: String, block: suspend () -> Unit) {
        busy = true
        viewJob?.cancel()
        scope.launch {
            try {
                block()
            } finally {
                if (me == phone) busy = false
            }
        }
    }

    private suspend fun fetchView(me: String, quiet: Boolean = false) {
        val result = runSuspendCatching { api.view(me).requireSuccess() }
        if (me != phone) return
        if (quiet && result.isFailure && load is FamilyLoad.Ready) return
        load = result.fold({ FamilyLoad.Ready(FamilyView.from(it.data)) }, { FamilyLoad.Failed(ApiError.message(it, LOAD_FAILED)) })
    }

    private suspend fun fetchOldLinks(me: String) {
        val result = runSuspendCatching { oldLinkApi.links(me).requireSuccess() }
        if (me == phone) result.onSuccess { oldLinks = it.data }
    }

    private suspend fun fetchAlerts(me: String) {
        val result = runSuspendCatching { api.alerts(me).requireSuccess() }
        if (me != phone) return
        result
            .onSuccess {
                alerts = AlertLoad.Ready(FamilyAlert.listFrom(it.data))
                if (reading) markSeen() else countUnread()
            }
            .onFailure { if (alerts !is AlertLoad.Ready) alerts = AlertLoad.Failed }
    }

    private fun countUnread() {
        val me = phone ?: return
        unread = FamilyAlert.unread((alerts as? AlertLoad.Ready)?.alerts.orEmpty(), seen.read(me))
    }

    private fun markSeen() {
        val me = phone ?: return
        val newest = FamilyAlert.newest((alerts as? AlertLoad.Ready)?.alerts.orEmpty())
        if (newest > seen.read(me)) seen.write(me, newest)
        unread = 0
    }

    private fun <T> ApiEnvelope<T>.requireSuccess(): ApiEnvelope<T> = also { check(it.success) { "family request refused" } }

    companion object {
        const val LOAD_FAILED = "Chưa tải được thông tin gia đình."
    }
}
