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
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.AlertText
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.ui.MainActivity

@SuppressLint("StaticFieldLeak")
object RedAlertOverlayManager {
    const val CHANNEL_ID = "smartguard_critical_alerts"
    private const val AUTO_DISMISS_MS = 30_000L
    private const val OVERLAY_TOP_PERCENT = 28
    private const val BODY_MAX_HEIGHT_PERCENT = 26

    private val mainHandler = Handler(Looper.getMainLooper())
    private var currentOverlayView: View? = null
    private var autoDismissTask: Runnable? = null

    fun show(
        context: Context,
        entity: String?,
        creditScore: Double,
        reason: String,
        fromUserTap: Boolean = false,
        actions: SosAlertActions = SosAlertActions()
    ) {
        val app = context.applicationContext
        AlertOverlayState.emitRedAlert(entity, creditScore, reason)
        if (!fromUserTap) {
            AlertSound.play(app)
            showHighPriorityNotification(app, entity, creditScore, reason, actions)
        }

        if (!Settings.canDrawOverlays(app)) {
            return
        }

        mainHandler.post { showOverlay(app, entity, creditScore, reason, actions) }
    }

    fun dismiss(context: Context) {
        val app = context.applicationContext
        mainHandler.post { removeOverlay(app) }
    }

    private fun showOverlay(
        context: Context,
        entity: String?,
        creditScore: Double,
        reason: String,
        actions: SosAlertActions
    ) {
        removeOverlay(context)
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
        val metrics = context.resources.displayMetrics
        val density = metrics.density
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
            y = metrics.heightPixels * OVERLAY_TOP_PERCENT / 100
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

        val titleView = TextView(context).apply {
            text = context.getString(if (entity == null) R.string.alert_sos_title else R.string.alert_overlay_title)
            setTextColor(Color.WHITE)
            textSize = 20f
            setTypeface(null, Typeface.BOLD)
        }

        val bodyView = TextView(context).apply {
            text = if (entity == null) {
                reason
            } else {
                context.getString(
                    R.string.alert_overlay_body,
                    AlertText.entity(entity),
                    RiskDisplay.formatScore(creditScore),
                    reason
                )
            }
            setTextColor(Color.WHITE)
            textSize = 16f
            setPadding(0, dp(6), 0, dp(8))
        }

        val hasActions = actions.callPhone != null || actions.location != null
        val maxBodyHeight = minOf(metrics.heightPixels * BODY_MAX_HEIGHT_PERCENT / 100, dp(200))
        val scrollContainer = object : ScrollView(context) {
            override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
                super.onMeasure(
                    widthMeasureSpec,
                    if (hasActions) MeasureSpec.makeMeasureSpec(maxBodyHeight, MeasureSpec.AT_MOST) else heightMeasureSpec
                )
            }
        }.apply {
            isVerticalScrollBarEnabled = true
            addView(
                bodyView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT
                )
            )
        }

        fun makeButton(label: String, textColor: Int, fillColor: Int, onClick: () -> Unit): Button =
            Button(context).apply {
                text = label
                isAllCaps = false
                textSize = 16f
                stateListAnimator = null
                minHeight = dp(48)
                setTextColor(textColor)
                background = RippleDrawable(
                    ColorStateList.valueOf(Color.argb(51, 122, 22, 32)),
                    GradientDrawable().apply {
                        cornerRadius = dp(24).toFloat()
                        setColor(fillColor)
                    },
                    null
                )
                setOnClickListener { onClick() }
            }

        fun addSpacedButton(button: Button) {
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(8)
            }
            container.addView(button, lp)
        }

        container.addView(titleView)
        container.addView(
            scrollContainer,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        actions.callPhone?.let { phone ->
            addSpacedButton(
                makeButton(
                    label = context.getString(R.string.alert_overlay_call_family),
                    textColor = Color.parseColor("#7A1620"),
                    fillColor = Color.WHITE
                ) {
                    val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone"))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (runCatching { context.startActivity(dialIntent) }.isSuccess) {
                        removeOverlay(context)
                    }
                }
            )
        }

        actions.location?.let { loc ->
            addSpacedButton(
                makeButton(
                    label = context.getString(R.string.alert_overlay_view_location),
                    textColor = Color.WHITE,
                    fillColor = Color.parseColor("#4D0E15")
                ) {
                    val mapIntent = Intent(Intent.ACTION_VIEW, Uri.parse(AreaAlert.googleMapsUrl(loc)))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (runCatching { context.startActivity(mapIntent) }.isSuccess) {
                        removeOverlay(context)
                    }
                }
            )
        }

        addSpacedButton(
            makeButton(
                label = context.getString(R.string.alert_overlay_close),
                textColor = Color.parseColor("#7A1620"),
                fillColor = Color.WHITE
            ) {
                removeOverlay(context)
            }
        )

        frame.addView(container)

        val added = runCatching { wm.addView(frame, params) }.isSuccess
        if (added) {
            currentOverlayView = frame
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

    private fun showHighPriorityNotification(
        context: Context,
        entity: String?,
        creditScore: Double,
        reason: String,
        actions: SosAlertActions
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        ensureChannel(context)
        val notificationId = "$entity|${actions.callPhone.orEmpty()}".hashCode()
        val openApp = PendingIntent.getActivity(
            context,
            notificationId,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle(
                if (entity == null) {
                    context.getString(R.string.alert_sos_title)
                } else {
                    context.getString(
                        R.string.alert_notification_title,
                        AlertText.entity(entity),
                        RiskDisplay.formatScore(creditScore)
                    )
                }
            )
            .setContentText(reason)
            .setStyle(NotificationCompat.BigTextStyle().bigText(reason))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setContentIntent(openApp)
            .setAutoCancel(true)

        actions.callPhone?.let { phone ->
            val dialPending = PendingIntent.getActivity(
                context,
                notificationId xor 1,
                Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, context.getString(R.string.alert_notification_action_call), dialPending)
        }

        actions.location?.let { loc ->
            val mapPending = PendingIntent.getActivity(
                context,
                notificationId xor 2,
                Intent(Intent.ACTION_VIEW, Uri.parse(AreaAlert.googleMapsUrl(loc))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, context.getString(R.string.alert_notification_action_location), mapPending)
        }

        manager.notify(notificationId, builder.build())
    }
}
