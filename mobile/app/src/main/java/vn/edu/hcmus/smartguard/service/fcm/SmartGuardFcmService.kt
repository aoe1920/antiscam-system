package vn.edu.hcmus.smartguard.service.fcm

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.alert.SosMessage
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.domain.PlainLanguage
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.service.FamilySignal

class SmartGuardFcmService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val suspiciousEntity = message.data["suspicious_entity"] ?: "Không rõ"
        val creditScore = message.data["credit_score"]?.toDoubleOrNull() ?: 0.0

        val alertNote = PlainLanguage.clean(message.notification?.body).ifEmpty { null }
            ?: PlainLanguage.clean(message.data["message"]).ifEmpty { null }
            ?: SosMessage.forGuardian(message.data["user_id"])

        RedAlertOverlayManager.show(
            context = this,
            source = AlertSource.FAMILY,
            alert = RedAlert(suspiciousEntity, creditScore, alertNote)
        )
        FamilySignal.raise()
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        DeviceRegistrar.register(this, token)
    }
}
