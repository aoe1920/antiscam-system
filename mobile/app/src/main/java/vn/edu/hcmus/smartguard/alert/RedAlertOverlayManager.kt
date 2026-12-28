package vn.edu.hcmus.smartguard.alert

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.res.ResourcesCompat
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.AlertText
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.ui.MainActivity

@SuppressLint("StaticFieldLeak")
object RedAlertOverlayManager {
    const val CHANNEL_ID = "smartguard_critical_alerts"
    private const val AUTO_DISMISS_MS = 30_000L
    private const val OVERLAY_TOP_PERCENT = 28

    private val mainHandler = Handler(Looper.getMainLooper())
    private var currentOverlayView: View? = null
    private var autoDismissTask: Runnable? = null

    fun show(
        context: Context,
        source: AlertSource,
        entity: String,
        creditScore: Double,
        reason: String,
        fromUserTap: Boolean = false
    ) {
        val app = context.applicationContext
        AlertOverlayState.emitRedAlert(source, entity, creditScore, reason)
        if (!fromUserTap) {
            AlertSound.play(app)
            showHighPriorityNotification(app, source, entity, creditScore, reason)
        }

        if (!Settings.canDrawOverlays(app)) {
            return
        }

        mainHandler.post { showOverlay(app, source, entity, creditScore, reason) }
    }

    fun dismiss(context: Context) {
        val app = context.applicationContext
        mainHandler.post { removeOverlay(app) }
    }

    private fun showOverlay(context: Context, source: AlertSource, entity: String, creditScore: Double, reason: String) {
        removeOverlay(context)
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
        val density = context.resources.displayMetrics.density
        fun dp(value: Int): Int = (value * density).toInt()

        @Suppress("DEPRECATION")
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = context.resources.displayMetrics.heightPixels * OVERLAY_TOP_PERCENT / 100
        }

        val frame = FrameLayout(context).apply { setPadding(dp(12), 0, dp(12), 0) }
        val container = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(Color.parseColor("#C22A33"), Color.parseColor("#A3202B"), Color.parseColor("#7A1620"))
            ).apply {
                cornerRadius = dp(28).toFloat()
                setStroke(dp(1), Color.argb(102, 255, 255, 255))
            }
            setPadding(dp(20), dp(16), dp(20), dp(16))
        }

        val regular = font(context, R.font.plus_jakarta_sans_regular, Typeface.DEFAULT)
        val strong = font(context, R.font.plus_jakarta_sans_semibold, Typeface.DEFAULT_BOLD)

        val titleView = TextView(context).apply {
            text = source.title
            setTextColor(Color.WHITE)
            textSize = 20f
            typeface = strong
        }

        val sourceIcon = ImageView(context).apply {
            setImageResource(source.icon)
            setPadding(dp(10), dp(10), dp(10), dp(10))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.argb(51, 255, 255, 255))
            }
        }

        val header = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(sourceIcon, LinearLayout.LayoutParams(dp(44), dp(44)).apply { marginEnd = dp(12) })
            addView(titleView, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }

        val bodyView = TextView(context).apply {
            text = context.getString(
                R.string.alert_overlay_body,
                AlertText.entity(entity),
                RiskDisplay.formatScore(creditScore),
                reason
            )
            setTextColor(Color.WHITE)
            textSize = 16f
            typeface = regular
            setPadding(0, dp(6), 0, dp(8))
        }

        val closeButton = Button(context).apply {
            text = context.getString(R.string.alert_overlay_close)
            isAllCaps = false
            textSize = 16f
            typeface = strong
            stateListAnimator = null
            minHeight = dp(48)
            setTextColor(Color.parseColor("#7A1620"))
            background = RippleDrawable(
                ColorStateList.valueOf(Color.argb(51, 122, 22, 32)),
                GradientDrawable().apply {
                    cornerRadius = dp(24).toFloat()
                    setColor(Color.WHITE)
                },
                null
            )
            setOnClickListener { removeOverlay(context) }
        }

        container.addView(header)
        container.addView(bodyView)
        container.addView(closeButton)
        frame.addView(container)

        val added = runCatching { wm.addView(frame, params) }.isSuccess
        if (added) {
            currentOverlayView = frame
            val task = Runnable { removeOverlay(context) }
            autoDismissTask = task
            mainHandler.postDelayed(task, AUTO_DISMISS_MS)
        }
    }

    private fun font(context: Context, id: Int, fallback: Typeface): Typeface =
        runCatching { ResourcesCompat.getFont(context, id) }.getOrNull() ?: fallback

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

    private fun showHighPriorityNotification(
        context: Context,
        source: AlertSource,
        entity: String,
        creditScore: Double,
        reason: String
    ) {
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
        val details = AlertText.banner(entity, creditScore, reason)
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
        manager.notify(source.name, entity.hashCode(), notification)
    }
}
