package vn.edu.hcmus.smartguard.service.fcm

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import vn.edu.hcmus.smartguard.alert.AlertSound
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar

class SmartGuardFcmService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val suspiciousEntity = message.data["suspicious_entity"] ?: "Không rõ"
        val creditScore = message.data["credit_score"]?.toDoubleOrNull() ?: 0.0
        val alertNote = message.notification?.body
            ?: message.data["message"]
            ?: "Người thân đang tiếp xúc thực thể lừa đảo mức CRITICAL!"

        AlertSound.play(this)
        RedAlertOverlayManager.show(
            context = this,
            entity = suspiciousEntity,
            creditScore = creditScore,
            reason = alertNote
        )
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        DeviceRegistrar.register(this, token)
    }
}
