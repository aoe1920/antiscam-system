package vn.edu.hcmus.smartguard.service

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * Dịch vụ nhận thông báo đẩy SOS bảo hộ gia đình và cảnh báo khu vực 3 km qua FCM (FR-4.1, FR-4.2, TC-10, TC-11).
 */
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
        // Token mới sẽ được đồng bộ qua POST /api/v1/sos/register-device khi người dùng đăng nhập
    }
}
