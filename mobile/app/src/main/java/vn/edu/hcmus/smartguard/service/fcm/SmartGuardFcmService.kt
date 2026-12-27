package vn.edu.hcmus.smartguard.service.fcm

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.alert.SosPush
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar

class SmartGuardFcmService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val parsed = SosPush.parse(message.data, message.sentTime) ?: return
        RedAlertOverlayManager.show(
            context = this,
            entity = parsed.entity,
            creditScore = parsed.creditScore,
            reason = parsed.reason,
            actions = parsed.actions
        )
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        DeviceRegistrar.register(this, token)
    }
}
