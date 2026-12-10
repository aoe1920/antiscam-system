package vn.edu.hcmus.smartguard.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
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

object RedAlertOverlayManager {
    private const val CHANNEL_ID = "smartguard_critical_alerts"
    private var currentOverlayView: View? = null

    fun show(context: Context, entity: String, creditScore: Double, reason: String) {
        AlertOverlayState.emitRedAlert(entity, creditScore, reason)
        showHighPriorityNotification(context, entity, creditScore, reason)

        if (!Settings.canDrawOverlays(context)) {
            return
        }

        Handler(Looper.getMainLooper()).post {
            dismiss(context)
            val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return@post
            val layoutFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_PHONE
            }

            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                layoutFlag,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
                y = 80
            }

            val container = LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(Color.parseColor("#B91C1C"))
                setPadding(36, 28, 36, 28)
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
                setPadding(0, 10, 0, 16)
            }

            val closeButton = Button(context).apply {
                text = "Đóng cảnh báo"
                setOnClickListener { dismiss(context) }
            }

            container.addView(titleView)
            container.addView(bodyView)
            container.addView(closeButton)

            runCatching {
                wm.addView(container, params)
                currentOverlayView = container
            }
        }
    }

    fun dismiss(context: Context) {
        val view = currentOverlayView ?: return
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
        runCatching { wm.removeView(view) }
        currentOverlayView = null
    }

    private fun showHighPriorityNotification(context: Context, entity: String, creditScore: Double, reason: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Cảnh báo khẩn cấp SmartGuard",
                NotificationManager.IMPORTANCE_HIGH
            )
            manager.createNotificationChannel(channel)
        }
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle("Cảnh báo đỏ: $entity ($creditScore/100)")
            .setContentText(reason)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        manager.notify(entity.hashCode(), notification)
    }
}
