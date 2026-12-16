package vn.edu.hcmus.smartguard.service.fcm

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.alert.SosMessage
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar

class SmartGuardFcmService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val suspiciousEntity = message.data["suspicious_entity"] ?: "Không rõ"
        val creditScore = message.data["credit_score"]?.toDoubleOrNull() ?: 0.0
        // Tin data-only (notification == null): lấy "message" nếu backend gửi kèm, nếu không thì
        // tự ghép từ user_id để người bảo hộ vẫn biết người thân nào gặp nguy.
        val alertNote = message.notification?.body
            ?: message.data["message"]?.takeIf { it.isNotBlank() }
            ?: SosMessage.forGuardian(message.data["user_id"])

        // show() tự phát âm thanh cảnh báo.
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
