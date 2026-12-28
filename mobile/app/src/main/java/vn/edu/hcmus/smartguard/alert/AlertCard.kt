package vn.edu.hcmus.smartguard.alert

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.util.TypedValue
import android.view.LayoutInflater
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.widget.ImageView
import android.widget.TextView
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.domain.RiskDisplay

object AlertCard {
    private const val SHORT_LABEL = 16
    private const val LONG_LABEL_SP = 16f
    private const val APPEAR_MS = 240L

    @SuppressLint("InflateParams")
    fun create(context: Context, source: AlertSource, alert: RedAlert, onClose: () -> Unit): View {
        val root = LayoutInflater.from(context).inflate(R.layout.alert_card, null)
        root.findViewById<View>(R.id.alert_card).background = cardBackground(context, source.tone)
        root.findViewById<ImageView>(R.id.alert_icon).apply {
            background = haloBackground(context, source.tone)
            setImageResource(source.icon)
        }
        root.findViewById<TextView>(R.id.alert_source).apply {
            text = source.title
            setTextColor(source.tone.eyebrow)
        }
        root.findViewById<TextView>(R.id.alert_advice).text = source.advice(alert.entityType)
        root.findViewById<TextView>(R.id.alert_entity).apply {
            text = alert.label
            if (alert.label.length > SHORT_LABEL) setTextSize(TypedValue.COMPLEX_UNIT_SP, LONG_LABEL_SP)
        }
        root.findViewById<TextView>(R.id.alert_reason).text = alert.reason
        root.findViewById<ScoreRing>(R.id.alert_ring).score = alert.creditScore
        root.findViewById<View>(R.id.alert_score).contentDescription =
            context.getString(R.string.alert_score_description, RiskDisplay.formatScore(alert.creditScore))
        root.findViewById<View>(R.id.alert_close).setOnClickListener { onClose() }
        return root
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
