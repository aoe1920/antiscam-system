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
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.service.call.HangUp
import vn.edu.hcmus.smartguard.ui.MainActivity

@SuppressLint("StaticFieldLeak")
object RedAlertOverlayManager {
    const val CHANNEL_ID = "smartguard_critical_alerts"
    const val EXTRA_ALARM_OFF = "smartguard_alarm_off"
    private const val AUTO_DISMISS_MS = AlertAlarm.MAX_MS
    private const val REFRESH_MS = 500L
    private const val OVERLAY_TOP_PERCENT = 28
    private const val MAX_WIDTH_DP = 440

    private val mainHandler = Handler(Looper.getMainLooper())
    private var currentOverlayView: View? = null
    private var autoDismissTask: Runnable? = null
    private var alarm: AlertAlarm? = null

    fun show(
        context: Context,
        source: AlertSource,
        alert: RedAlert,
        fromUserTap: Boolean = false,
        actions: SosAlertActions = SosAlertActions(),
        hangUp: HangUp? = null
    ) {
        val app = context.applicationContext
        val canDraw = Settings.canDrawOverlays(app)
        if (!fromUserTap) {
            val handledByService = AlertRingPolicy.shouldUseForegroundService(
                canDrawOverlays = canDraw,
                keepsRinging = source.keepsRinging,
                fromUserTap = false
            ) && AlertRingService.start(app, source, alert, actions)
            if (handledByService) {
                mainHandler.post { alarm?.stop() }
            } else {
                AlertRingService.stop(app)
                mainHandler.post { alarmOf(app).start(repeat = source.keepsRinging) }
            }
            if (!handledByService) {
                showHighPriorityNotification(app, source, alert, actions)
            }
        }

        if (!canDraw) {
            return
        }

        mainHandler.post { showOverlay(app, source, alert, actions, hangUp) }
    }

    fun dismiss(context: Context) {
        val app = context.applicationContext
        AlertRingService.stop(app)
        mainHandler.post { closeCard(app) }
    }

    fun stopAlarm(context: Context? = null) {
        if (context != null) AlertRingService.stop(context.applicationContext)
        mainHandler.post { alarm?.stop() }
    }

    private fun alarmOf(app: Context): AlertAlarm =
        alarm ?: AlertAlarm(
            output = PhoneAlarm(app),
            now = SystemClock::elapsedRealtime,
            later = { delayMs, task -> mainHandler.postDelayed(task, delayMs) }
        ).also { alarm = it }

    private fun closeCard(context: Context) {
        AlertRingService.stop(context)
        alarm?.stop()
        removeOverlay(context)
    }

    private fun showOverlay(context: Context, source: AlertSource, alert: RedAlert, actions: SosAlertActions, hangUp: HangUp?) {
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

        fun openAndClose(intent: Intent) {
            if (runCatching { context.startActivity(intent) }.isSuccess) closeCard(context)
        }
        fun endCallAndClose(call: HangUp) {
            if (!call.press()) Toast.makeText(context, R.string.alert_hang_up_failed, Toast.LENGTH_LONG).show()
            closeCard(context)
        }
        val buttons = source.actionsOnCard(actions, canHangUp = hangUp?.available() == true).mapNotNull { action ->
            when (action) {
                AlertAction.HANG_UP -> hangUp?.let { call ->
                    AlertButton(context.getString(R.string.alert_overlay_hang_up), main = true, stays = call::available) { endCallAndClose(call) }
                }
                AlertAction.CALL_FAMILY -> actions.callPhone?.let { phone ->
                    AlertButton(context.getString(R.string.alert_overlay_call_family), main = true) { openAndClose(dial(phone)) }
                }
                AlertAction.SEE_PLACE -> actions.location?.let { place ->
                    AlertButton(context.getString(R.string.alert_overlay_view_location), main = false) { openAndClose(map(place)) }
                }
            }
        }

        val card = AlertCard.create(context, source, alert, buttons) { closeCard(context) }
        val added = runCatching { wm.addView(card, params) }.isSuccess
        if (added) {
            AlertCard.appear(card)
            currentOverlayView = card
            val task = Runnable { closeCard(context) }
            autoDismissTask = task
            mainHandler.postDelayed(task, AUTO_DISMISS_MS)
            if (hangUp != null) refreshButtons(card)
        }
    }

    private fun refreshButtons(card: View) {
        if (currentOverlayView !== card) return
        AlertCard.hideStaleButtons(card)
        mainHandler.postDelayed({ refreshButtons(card) }, REFRESH_MS)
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

    private fun dial(phone: String): Intent =
        Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    private fun map(place: LatLng): Intent =
        Intent(Intent.ACTION_VIEW, Uri.parse(AreaAlert.googleMapsUrl(place))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun ensureChannel(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.alert_channel_name),
            NotificationManager.IMPORTANCE_HIGH
        )
        manager.createNotificationChannel(channel)
    }

    private fun showHighPriorityNotification(context: Context, source: AlertSource, alert: RedAlert, actions: SosAlertActions) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        ensureChannel(context)
        val notificationId = "${alert.entity}|${actions.callPhone.orEmpty()}".hashCode()
        fun pending(requestCode: Int, intent: Intent): PendingIntent = PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val openApp = pending(
            notificationId,
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(EXTRA_ALARM_OFF, true)
        )
        val alarmOff = PendingIntent.getBroadcast(
            context,
            0,
            Intent(context, AlarmOffReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val details = source.notice(alert)
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(source.icon)
            .setContentTitle(source.titleOf(alert))
            .setContentText(details)
            .setStyle(NotificationCompat.BigTextStyle().bigText(details))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setContentIntent(openApp)
            .setDeleteIntent(alarmOff)
            .setAutoCancel(true)
        actions.callPhone?.let {
            notification.addAction(0, context.getString(R.string.alert_notification_action_call), pending(notificationId xor 1, dial(it)))
        }
        actions.location?.let {
            notification.addAction(0, context.getString(R.string.alert_notification_action_location), pending(notificationId xor 2, map(it)))
        }
        if (source.keepsRinging) notification.addAction(0, context.getString(R.string.alert_notification_action_quiet), alarmOff)
        manager.notify(source.name, notificationId, notification.build())
    }
}
