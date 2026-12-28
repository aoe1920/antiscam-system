package vn.edu.hcmus.smartguard.alert

import androidx.annotation.DrawableRes
import vn.edu.hcmus.smartguard.R

enum class AlertSource(val title: String, @DrawableRes val icon: Int) {
    CALL("Cuộc gọi nguy hiểm", R.drawable.ic_alert_call),
    MESSAGE("Tin nhắn nguy hiểm", R.drawable.ic_alert_message),
    EMAIL("Email nguy hiểm", R.drawable.ic_alert_email),
    FAMILY("Cảnh báo từ người thân", R.drawable.ic_alert_family),
    CHECK("Kết quả nguy hiểm", R.drawable.ic_alert_check)
}
