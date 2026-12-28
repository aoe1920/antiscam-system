package vn.edu.hcmus.smartguard.alert

import androidx.annotation.DrawableRes
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.AlertText
import vn.edu.hcmus.smartguard.domain.RedAlert

enum class AlertSource(val title: String, @DrawableRes val icon: Int, val tone: AlertTone) {
    CALL("Cuộc gọi nguy hiểm", R.drawable.ic_alert_call, AlertTone.RED),
    MESSAGE("Tin nhắn nguy hiểm", R.drawable.ic_alert_message, AlertTone.ORANGE),
    EMAIL("Email nguy hiểm", R.drawable.ic_alert_email, AlertTone.ORANGE),
    FAMILY("Cảnh báo từ người thân", R.drawable.ic_alert_family, AlertTone.RED);

    fun advice(entityType: String): String = when (this) {
        CALL -> "Hãy từ chối cuộc gọi"
        FAMILY -> "Hãy gọi hỏi thăm ngay"
        MESSAGE, EMAIL -> when (entityType) {
            "domain" -> "Đừng mở liên kết"
            "phone_number" -> "Đừng gọi lại số này"
            "bank_account" -> "Đừng chuyển tiền"
            else -> "Đừng làm theo yêu cầu"
        }
    }

    fun notice(alert: RedAlert): String =
        if (this == FAMILY) "${alert.reason} ${AlertText.subject(alert)}" else AlertText.details(alert)
}
