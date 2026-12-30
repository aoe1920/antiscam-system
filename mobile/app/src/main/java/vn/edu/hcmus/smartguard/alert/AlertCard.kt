package vn.edu.hcmus.smartguard.alert

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.util.TypedValue
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.domain.RiskDisplay

class AlertButton(val label: String, val main: Boolean, val stays: () -> Boolean = { true }, val onClick: () -> Unit)

object AlertCard {
    private const val SHORT_LABEL = 16
    private const val LONG_LABEL_SP = 16f
    private const val APPEAR_MS = 240L

    @SuppressLint("InflateParams")
    fun create(
        context: Context,
        source: AlertSource,
        alert: RedAlert,
        buttons: List<AlertButton>,
        onClose: () -> Unit
    ): View {
        val inflater = LayoutInflater.from(context)
        val root = inflater.inflate(R.layout.alert_card, null)
        root.findViewById<View>(R.id.alert_card).background = cardBackground(context, source.tone)
        root.findViewById<ImageView>(R.id.alert_icon).apply {
            background = haloBackground(context, source.tone)
            setImageResource(source.icon)
        }
        root.findViewById<TextView>(R.id.alert_source).apply {
            text = source.titleOf(alert)
            setTextColor(source.tone.eyebrow)
        }
        root.findViewById<TextView>(R.id.alert_advice).text = source.advice(alert.entityType)
        val label = alert.label
        root.findViewById<TextView>(R.id.alert_entity).apply {
            text = label
            visibility = if (label == null) View.GONE else View.VISIBLE
            if (label != null && label.length > SHORT_LABEL) setTextSize(TypedValue.COMPLEX_UNIT_SP, LONG_LABEL_SP)
        }
        root.findViewById<TextView>(R.id.alert_reason).text = alert.reason
        root.findViewById<ScoreRing>(R.id.alert_ring).score = alert.creditScore
        root.findViewById<View>(R.id.alert_score).apply {
            visibility = if (label == null) View.GONE else View.VISIBLE
            contentDescription = context.getString(R.string.alert_score_description, RiskDisplay.formatScore(alert.creditScore))
        }
        val row = root.findViewById<ViewGroup>(R.id.alert_buttons)
        for (button in buttons) {
            val layout = if (button.main) R.layout.alert_button_main else R.layout.alert_button_side
            row.addView(
                (inflater.inflate(layout, row, false) as Button).apply {
                    text = button.label
                    tag = button
                    setOnClickListener { button.onClick() }
                }
            )
        }
        root.findViewById<View>(R.id.alert_close).setOnClickListener { onClose() }
        return root
    }

    fun hideStaleButtons(root: View) {
        val row = root.findViewById<ViewGroup>(R.id.alert_buttons)
        for (i in 0 until row.childCount) {
            val view = row.getChildAt(i)
            if (view.visibility == View.VISIBLE && (view.tag as? AlertButton)?.stays?.invoke() == false) view.visibility = View.GONE
        }
    }

    fun appear(root: View) {
        if (!ValueAnimator.areAnimatorsEnabled()) return
        root.findViewById<View>(R.id.alert_card).apply {
            alpha = 0f
            translationY = 7 * resources.displayMetrics.density
            animate().alpha(1f).translationY(0f).setDuration(APPEAR_MS).setInterpolator(DecelerateInterpolator()).start()
        }
    }
}
