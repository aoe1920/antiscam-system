package vn.edu.hcmus.smartguard.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import vn.edu.hcmus.smartguard.ui.MainActivity

object RedAlertOverlayManager {
    private const val CHANNEL_ID = "smartguard_critical_alerts"
    private const val AUTO_DISMISS_MS = 30_000L

    private val mainHandler = Handler(Looper.getMainLooper())
    private var currentOverlayView: View? = null
    private var autoDismissTask: Runnable? = null

    fun show(context: Context, entity: String, creditScore: Double, reason: String) {
        val app = context.applicationContext
        AlertOverlayState.emitRedAlert(entity, creditScore, reason)
        showHighPriorityNotification(app, entity, creditScore, reason)

        if (!Settings.canDrawOverlays(app)) {
            return
        }

        mainHandler.post { showOverlay(app, entity, creditScore, reason) }
    }

    fun dismiss(context: Context) {
        val app = context.applicationContext
        mainHandler.post { removeOverlay(app) }
    }

    private fun showOverlay(context: Context, entity: String, creditScore: Double, reason: String) {
        removeOverlay(context)
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
        val density = context.resources.displayMetrics.density
        fun dp(value: Int): Int = (value * density).toInt()

        val layoutFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        @Suppress("DEPRECATION")
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            layoutFlag,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = dp(32)
        }

        val container = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#B91C1C"))
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }

        val titleView = TextView(context).apply {
            text = "CẢNH BÁO NGUY HIỂM — SMARTGUARD"
            setTextColor(Color.WHITE)
            textSize = 16f
            setTypeface(null, Typeface.BOLD)
        }

        val bodyView = TextView(context).apply {
            text = "Thực thể: $entity | Điểm tín nhiệm: $creditScore/100\n$reason"
            setTextColor(Color.WHITE)
            textSize = 14f
            setPadding(0, dp(6), 0, dp(8))
        }

        val closeButton = Button(context).apply {
            text = "Đóng cảnh báo"
            setOnClickListener { removeOverlay(context) }
        }

        container.addView(titleView)
        container.addView(bodyView)
        container.addView(closeButton)

        val added = runCatching { wm.addView(container, params) }.isSuccess
        if (added) {
            currentOverlayView = container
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

    private fun showHighPriorityNotification(context: Context, entity: String, creditScore: Double, reason: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Cảnh báo khẩn cấp SmartGuard",
                NotificationManager.IMPORTANCE_HIGH
            )
            manager.createNotificationChannel(channel)
        }
        val openApp = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle("Cảnh báo đỏ: $entity ($creditScore/100)")
            .setContentText(reason)
            .setStyle(NotificationCompat.BigTextStyle().bigText(reason))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setContentIntent(openApp)
            .setAutoCancel(true)
            .build()
        manager.notify(entity.hashCode(), notification)
    }
}
