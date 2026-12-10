package vn.edu.hcmus.smartguard.service

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage


class SmartGuardFcmService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val suspiciousEntity = message.data["suspicious_entity"] ?: "Không rõ"
        val creditScore = message.data["credit_score"]?.toDoubleOrNull() ?: 0.0
        val alertNote = message.notification?.body ?: "Người thân đang tiếp xúc thực thể lừa đảo mức CRITICAL!"

        AlertOverlayState.emitRedAlert(
            entity = suspiciousEntity,
            creditScore = creditScore,
            reason = alertNote
        )
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)

    }
}
