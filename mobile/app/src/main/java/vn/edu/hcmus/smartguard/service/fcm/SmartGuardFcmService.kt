package vn.edu.hcmus.smartguard.service.fcm

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.alert.SosPush
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.domain.AreaAlertFilter
import vn.edu.hcmus.smartguard.service.FamilySignal

object FcmMessageRouter {
    const val TYPE_SOS = "SOS"
    const val TYPE_FAMILY_INVITE = "FAMILY_INVITE"

    enum class Kind { SOS, AREA_ALERT, FAMILY_INVITE, IGNORE }

    fun classify(data: Map<String, String>): Kind = when (data["type"]?.trim()?.uppercase()) {
        null, "", TYPE_SOS -> Kind.SOS
        AreaAlertFilter.TYPE_AREA_ALERT -> Kind.AREA_ALERT
        TYPE_FAMILY_INVITE -> Kind.FAMILY_INVITE
        else -> Kind.IGNORE
    }
}

class SmartGuardFcmService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        SessionStore.refreshIfDue()
        val data = message.data
        when (FcmMessageRouter.classify(data)) {
            FcmMessageRouter.Kind.AREA_ALERT -> RegularNotifier.handleAreaAlert(this, data)
            FcmMessageRouter.Kind.FAMILY_INVITE -> {
                RegularNotifier.handleFamilyInvite(this, data)
                FamilySignal.raise()
            }
            FcmMessageRouter.Kind.SOS -> {
                val push = SosPush.parse(data, message.sentTime) ?: return
                RedAlertOverlayManager.show(this, AlertSource.FAMILY, push.alert, actions = push.actions)
                FamilySignal.raise()
            }
            FcmMessageRouter.Kind.IGNORE -> Unit
        }
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        DeviceRegistrar.register(this, token)
    }
}
