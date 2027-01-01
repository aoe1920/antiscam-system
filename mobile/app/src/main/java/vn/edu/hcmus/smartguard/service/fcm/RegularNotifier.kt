package vn.edu.hcmus.smartguard.service.fcm

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.data.local.AreaAlertStore
import vn.edu.hcmus.smartguard.domain.AreaAlertFilter
import vn.edu.hcmus.smartguard.domain.DeviceFix
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.ui.MainActivity

object RegularNotifier {
    const val CHANNEL_INFO = "smartguard_info_alerts"
    const val EXTRA_OPEN_AREA_ALERT_ID = "open_area_alert_id"
    const val EXTRA_OPEN_TAB = "open_tab"
    const val TAB_FAMILY = "family"

    fun ensureChannel(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channel = NotificationChannel(
            CHANNEL_INFO,
            "Thông báo khu vực & gia đình",
            NotificationManager.IMPORTANCE_DEFAULT
        )
        manager.createNotificationChannel(channel)
    }

    fun handleAreaAlert(context: Context, data: Map<String, String>) {
        val alert = AreaAlertFilter.parse(data) ?: return
        val enabled = AreaAlertStore.isEnabled(context)
        val seen = AreaAlertStore.hasSeen(context, alert.alertId)
        val fix = readLastKnownFix(context)
        if (!AreaAlertFilter.shouldShow(alert, enabled, seen, fix, System.currentTimeMillis())) return
        AreaAlertStore.markSeen(context, alert.alertId)
        val intent = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_OPEN_AREA_ALERT_ID, alert.alertId)
        showNotification(context, alert.alertId.hashCode(), alert.title, alert.body, intent)
    }

    fun handleFamilyInvite(context: Context, data: Map<String, String>) {
        val title = data["title"]?.trim()?.takeIf { it.isNotEmpty() } ?: "Lời mời vào gia đình SmartGuard"
        val body = data["body"]?.trim()?.takeIf { it.isNotEmpty() } ?: "Mở tab Gia đình để xem và xác nhận lời mời."
        val id = ("invite|" + data["family_id"].orEmpty() + "|" + data["invited_by_phone"].orEmpty()).hashCode()
        val intent = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_OPEN_TAB, TAB_FAMILY)
        showNotification(context, id, title, body, intent)
    }

    private fun showNotification(context: Context, id: Int, title: String, body: String, tapIntent: Intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        ensureChannel(context)
        val pi = PendingIntent.getActivity(
            context,
            id,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(context, CHANNEL_INFO)
            .setSmallIcon(R.drawable.ic_alert_family)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        manager.notify("info", id, notification)
    }

    @Suppress("MissingPermission")
    private fun readLastKnownFix(context: Context): DeviceFix? {
        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) return null
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val providers = listOfNotNull(
            LocationManager.GPS_PROVIDER.takeIf { fine },
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        )
        val best = providers
            .mapNotNull { runCatching { manager.getLastKnownLocation(it) }.getOrNull() }
            .maxByOrNull { it.time } ?: return null
        return DeviceFix(LatLng(best.latitude, best.longitude), best.time)
    }
}
