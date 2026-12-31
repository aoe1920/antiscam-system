package vn.edu.hcmus.smartguard.service.fcm

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.alert.SosPush
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.service.FamilySignal

class SmartGuardFcmService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val push = SosPush.parse(message.data, message.sentTime) ?: return
        RedAlertOverlayManager.show(this, AlertSource.FAMILY, push.alert, actions = push.actions)
        FamilySignal.raise()
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        DeviceRegistrar.register(this, token)
    }
}
