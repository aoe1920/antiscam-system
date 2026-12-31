package vn.edu.hcmus.smartguard.service.call

import android.os.Build
import android.telecom.Call
import android.telecom.CallScreeningService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.CallLine
import vn.edu.hcmus.smartguard.data.device.ContactsHelper
import vn.edu.hcmus.smartguard.data.local.DayStatsStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AlertReason
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.service.AutoSos
import vn.edu.hcmus.smartguard.ui.home.PermissionChecker

class SmartGuardCallScreeningService : CallScreeningService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private fun guardFor(turn: CallTurn): IncomingCallGuard {
        val app = applicationContext
        return IncomingCallGuard(
            sosScope = AutoSos.scope,
            isInContacts = { ContactsHelper.isInContacts(app, it) },
            lookup = {
                EntityVerifier.verify(
                    EntityVerifier.TYPE_PHONE,
                    it,
                    UserPrefs.getUserPhone(app),
                    SmartGuardNetwork.fastApi,
                    ownerApi = SmartGuardNetwork.ownerFastVerifyApi
                )
            },
            offline = LocalOfflineBlacklist::checkOffline,
            showAlert = { number, verdict ->
                val alert = RedAlert(number, verdict.credit_score, AlertReason.of(verdict), EntityVerifier.TYPE_PHONE)
                val hangUp = HangUp.offer(turn, CallLine(app), PermissionChecker.canHangUp(app))
                RedAlertOverlayManager.show(app, AlertSource.CALL, alert, hangUp = hangUp)
            },
            sendSos = { number, verdict -> AutoSos.send(app, number, verdict, AutoSos.FROM_CALL) },
            onChecked = { DayStatsStore.record(app, RiskDisplay.of(it.risk_level, it.credit_score, it.is_whitelisted)) }
        )
    }

    override fun onScreenCall(callDetails: Call.Details) {
        val turn = CallTurn.begin(lineFree = CallLine(applicationContext).free)
        val allowCall = CallResponse.Builder().setDisallowCall(false).build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            callDetails.callDirection != Call.Details.DIRECTION_INCOMING
        ) {
            runCatching { respondToCall(callDetails, allowCall) }
            return
        }

        val rawNumber = callDetails.handle?.schemeSpecificPart.orEmpty()
        SessionStore.refreshIfDue()
        scope.launch { guardFor(turn).handle(rawNumber) { respondToCall(callDetails, allowCall) } }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
