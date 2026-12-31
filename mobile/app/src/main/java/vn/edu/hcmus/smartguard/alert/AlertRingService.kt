package vn.edu.hcmus.smartguard.alert

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.ui.MainActivity

object AlertRingPolicy {
    fun shouldUseForegroundService(
        canDrawOverlays: Boolean,
        keepsRinging: Boolean,
        fromUserTap: Boolean
    ): Boolean = !fromUserTap && keepsRinging && !canDrawOverlays
}

class AlertRingService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var alarm: AlertAlarm? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopAlarmAndSelf()
            return START_NOT_STICKY
        }

        val title = intent?.getStringExtra(EXTRA_TITLE) ?: getString(R.string.app_name)
        val body = intent?.getStringExtra(EXTRA_BODY).orEmpty()
        val icon = intent?.getIntExtra(EXTRA_ICON, R.drawable.ic_alert_call) ?: R.drawable.ic_alert_call
        val callPhone = intent?.getStringExtra(EXTRA_CALL_PHONE)
        val lat = if (intent?.hasExtra(EXTRA_LAT) == true) intent.getDoubleExtra(EXTRA_LAT, 0.0) else null
        val lng = if (intent?.hasExtra(EXTRA_LNG) == true) intent.getDoubleExtra(EXTRA_LNG, 0.0) else null
        val location = if (lat != null && lng != null) LatLng(lat, lng) else null

        RedAlertOverlayManager.ensureChannel(this)
        val notification = buildNotification(title, body, icon, callPhone, location)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE
        } else {
            0
        }
        val started = runCatching {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
        }.isSuccess
        if (!started) {
            stopSelf()
            return START_NOT_STICKY
        }

        running = true
        val activeAlarm = alarm ?: AlertAlarm(
            output = PhoneAlarm(applicationContext),
            now = SystemClock::elapsedRealtime,
            later = { delayMs, task -> handler.postDelayed(task, delayMs) },
            onStopped = { finishService() }
        ).also { alarm = it }
        activeAlarm.start(repeat = true)
        return START_NOT_STICKY
    }

    override fun onTimeout(startId: Int) {
        stopAlarmAndSelf()
    }

    override fun onDestroy() {
        running = false
        alarm?.stop()
        handler.removeCallbacksAndMessages(null)
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    private fun stopAlarmAndSelf() {
        alarm?.stop()
        finishService()
    }

    private fun finishService() {
        running = false
        handler.removeCallbacksAndMessages(null)
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun buildNotification(
        title: String,
        body: String,
        icon: Int,
        callPhone: String?,
        location: LatLng?
    ) = NotificationCompat.Builder(this, RedAlertOverlayManager.CHANNEL_ID)
        .setSmallIcon(icon)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setOngoing(true)
        .setSilent(true)
        .setContentIntent(
            PendingIntent.getActivity(
                this,
                NOTIFICATION_ID,
                Intent(this, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    .putExtra(RedAlertOverlayManager.EXTRA_ALARM_OFF, true),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        )
        .apply {
            callPhone?.let {
                addAction(
                    0,
                    getString(R.string.alert_notification_action_call),
                    PendingIntent.getActivity(
                        this@AlertRingService,
                        NOTIFICATION_ID xor 1,
                        Intent(Intent.ACTION_DIAL, Uri.parse("tel:$it")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                )
            }
            location?.let {
                addAction(
                    0,
                    getString(R.string.alert_notification_action_location),
                    PendingIntent.getActivity(
                        this@AlertRingService,
                        NOTIFICATION_ID xor 2,
                        Intent(Intent.ACTION_VIEW, Uri.parse(AreaAlert.googleMapsUrl(it))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                )
            }
        }
        .addAction(0, getString(R.string.alert_notification_action_quiet), stopPendingIntent(this))
        .setDeleteIntent(stopPendingIntent(this))
        .build()

    companion object {
        const val ACTION_START = "vn.edu.hcmus.smartguard.action.START_ALARM_RING"
        const val ACTION_STOP = "vn.edu.hcmus.smartguard.action.STOP_ALARM_RING"
        private const val EXTRA_TITLE = "title"
        private const val EXTRA_BODY = "body"
        private const val EXTRA_ICON = "icon"
        private const val EXTRA_CALL_PHONE = "call_phone"
        private const val EXTRA_LAT = "lat"
        private const val EXTRA_LNG = "lng"
        private const val NOTIFICATION_ID = 41015

        @Volatile
        var running: Boolean = false
            private set

        fun start(context: Context, source: AlertSource, alert: RedAlert, actions: SosAlertActions = SosAlertActions()): Boolean {
            val intent = Intent(context, AlertRingService::class.java)
                .setAction(ACTION_START)
                .putExtra(EXTRA_TITLE, source.titleOf(alert))
                .putExtra(EXTRA_BODY, source.notice(alert))
                .putExtra(EXTRA_ICON, source.icon)
                .apply {
                    actions.callPhone?.let { putExtra(EXTRA_CALL_PHONE, it) }
                    actions.location?.let {
                        putExtra(EXTRA_LAT, it.lat)
                        putExtra(EXTRA_LNG, it.lng)
                    }
                }
            return runCatching {
                ContextCompat.startForegroundService(context, intent)
                running = true
            }.isSuccess
        }

        fun stop(context: Context) {
            if (!running) return
            running = false
            runCatching { context.stopService(Intent(context, AlertRingService::class.java)) }
        }

        private fun stopPendingIntent(context: Context): PendingIntent = PendingIntent.getBroadcast(
            context,
            NOTIFICATION_ID,
            Intent(context, AlarmOffReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
