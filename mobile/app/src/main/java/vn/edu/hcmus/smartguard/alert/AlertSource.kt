package vn.edu.hcmus.smartguard.alert

import androidx.annotation.DrawableRes
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.AlertText
import vn.edu.hcmus.smartguard.domain.RedAlert

enum class AlertSource(val title: String, @DrawableRes val icon: Int) {
    CALL("Cuộc gọi nguy hiểm", R.drawable.ic_alert_call),
    MESSAGE("Tin nhắn nguy hiểm", R.drawable.ic_alert_message),
    EMAIL("Email nguy hiểm", R.drawable.ic_alert_email),
    FAMILY("Cảnh báo từ người thân", R.drawable.ic_alert_family);

    val keepsRinging: Boolean
        get() = this == CALL || this == FAMILY

    fun titleOf(alert: RedAlert): String = if (this == FAMILY && alert.entity == null) NEEDS_HELP else title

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
        if (this == FAMILY) listOfNotNull(alert.reason, AlertText.subject(alert)).joinToString(" ") else AlertText.details(alert)

    private companion object {
        const val NEEDS_HELP = "Người thân cần bạn hỗ trợ"
    }
}
