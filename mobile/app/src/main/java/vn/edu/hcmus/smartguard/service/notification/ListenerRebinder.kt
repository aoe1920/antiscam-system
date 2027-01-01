package vn.edu.hcmus.smartguard.service.notification

import android.content.ComponentName
import android.content.Context
import android.service.notification.NotificationListenerService
import androidx.core.app.NotificationManagerCompat

object ListenerRebinder {
    fun rebindIfNeeded(
        enabled: Boolean,
        connected: Boolean,
        requestRebind: () -> Unit
    ): Boolean {
        if (!enabled || connected) return false
        return runCatching { requestRebind() }.isSuccess
    }

    fun ensureBound(context: Context): Boolean {
        val enabled = NotificationManagerCompat.getEnabledListenerPackages(context)
            .contains(context.packageName)
        return rebindIfNeeded(enabled, SmartGuardNotificationListenerService.connected) {
            NotificationListenerService.requestRebind(
                ComponentName(context, SmartGuardNotificationListenerService::class.java)
            )
        }
    }
}
