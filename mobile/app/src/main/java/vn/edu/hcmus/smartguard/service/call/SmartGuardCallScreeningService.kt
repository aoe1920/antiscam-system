package vn.edu.hcmus.smartguard.service.call

import android.content.Context
import android.os.Build
import android.telecom.Call
import android.telecom.CallScreeningService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.ContactsHelper
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.SosTriggerPayload
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.AlertReason

class SmartGuardCallScreeningService : CallScreeningService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val guard by lazy {
        val app = applicationContext
        IncomingCallGuard(
            sosScope = sosScope,
            isInContacts = { ContactsHelper.isInContacts(app, it) },
            lookup = { EntityVerifier.verify(EntityVerifier.TYPE_PHONE, it, api = SmartGuardNetwork.fastApi) },
            offline = LocalOfflineBlacklist::checkOffline,
            showAlert = { number, verdict ->
                RedAlertOverlayManager.show(app, number, verdict.credit_score, AlertReason.of(verdict))
            },
            sendSos = { number, verdict -> triggerSos(app, number, verdict) }
        )
    }

    override fun onScreenCall(callDetails: Call.Details) {
        val allowCall = CallResponse.Builder().setDisallowCall(false).build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            callDetails.callDirection != Call.Details.DIRECTION_INCOMING
        ) {
            runCatching { respondToCall(callDetails, allowCall) }
            return
        }

        val rawNumber = callDetails.handle?.schemeSpecificPart.orEmpty()
        scope.launch { guard.handle(rawNumber) { respondToCall(callDetails, allowCall) } }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private companion object {
        val sosScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

        suspend fun triggerSos(app: Context, number: String, verdict: VerificationDto) {
            val ownerPhone = UserPrefs.getUserPhone(app) ?: return
            val location = LocationHelper.lastKnown(app)
            SmartGuardNetwork.sosApi.triggerSos(
                SosTriggerPayload(
                    user_id = ownerPhone,
                    suspicious_entity = number,
                    credit_score = verdict.credit_score,
                    lat = location?.first,
                    lng = location?.second
                )
            )
        }
    }
}
