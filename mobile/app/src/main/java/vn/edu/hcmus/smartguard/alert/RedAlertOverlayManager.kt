package vn.edu.hcmus.smartguard.alert

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.AlertText
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.ui.MainActivity

@SuppressLint("StaticFieldLeak")
object RedAlertOverlayManager {
    const val CHANNEL_ID = "smartguard_critical_alerts"
    private const val AUTO_DISMISS_MS = 30_000L
    private const val OVERLAY_TOP_PERCENT = 28
    private const val MAX_WIDTH_DP = 440

    private val mainHandler = Handler(Looper.getMainLooper())
    private var currentOverlayView: View? = null
    private var autoDismissTask: Runnable? = null

    fun show(context: Context, source: AlertSource, alert: RedAlert, fromUserTap: Boolean = false) {
        val app = context.applicationContext
        AlertOverlayState.emitRedAlert(source, alert)
        if (!fromUserTap) {
            AlertSound.play(app)
            showHighPriorityNotification(app, source, alert)
        }

        if (!Settings.canDrawOverlays(app)) {
            return
        }

        mainHandler.post { showOverlay(app, source, alert) }
    }

    fun dismiss(context: Context) {
        val app = context.applicationContext
        mainHandler.post { removeOverlay(app) }
    }

    private fun showOverlay(context: Context, source: AlertSource, alert: RedAlert) {
        removeOverlay(context)
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
        val screen = context.resources.displayMetrics

        @Suppress("DEPRECATION")
        val params = WindowManager.LayoutParams(
            minOf(screen.widthPixels, (MAX_WIDTH_DP * screen.density).toInt()),
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = screen.heightPixels * OVERLAY_TOP_PERCENT / 100
        }

        val card = AlertCard.create(context, source, alert) { removeOverlay(context) }
        val added = runCatching { wm.addView(card, params) }.isSuccess
        if (added) {
            AlertCard.appear(card)
            currentOverlayView = card
            val task = Runnable { removeOverlay(context) }
            autoDismissTask = task
            mainHandler.postDelayed(task, AUTO_DISMISS_MS)
        }
    }

    private fun removeOverlay(context: Context) {
        autoDismissTask?.let { mainHandler.removeCallbacks(it) }
        autoDismissTask = null
        val view = currentOverlayView ?: return
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager
        if (wm != null) {
            runCatching { wm.removeView(view) }
        }
        currentOverlayView = null
    }

    fun ensureChannel(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.alert_channel_name),
            NotificationManager.IMPORTANCE_HIGH
        )
        manager.createNotificationChannel(channel)
    }

    private fun showHighPriorityNotification(context: Context, source: AlertSource, alert: RedAlert) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        ensureChannel(context)
        val openApp = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val details = AlertText.banner(alert)
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(source.icon)
            .setContentTitle(source.title)
            .setContentText(details)
            .setStyle(NotificationCompat.BigTextStyle().bigText(details))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setContentIntent(openApp)
            .setAutoCancel(true)
            .build()
        manager.notify(source.name, alert.entity.hashCode(), notification)
    }
}
