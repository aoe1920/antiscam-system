package vn.edu.hcmus.smartguard.alert

import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.util.AttributeSet
import android.view.View
import androidx.core.content.res.ResourcesCompat
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.RiskDisplay

private const val SLANT = 150.0

private class CardBackground(private val radius: Float, private val stroke: Float) : Drawable() {
    private val box = RectF()
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = stroke
        color = AlertPalette.CARD_EDGE
    }

    override fun onBoundsChange(bounds: Rect) {
        box.set(bounds)
        val angle = Math.toRadians(SLANT)
        val half = (abs(box.width() * sin(angle)) + abs(box.height() * cos(angle))) / 2
        val dx = (sin(angle) * half).toFloat()
        val dy = (-cos(angle) * half).toFloat()
        fill.shader = LinearGradient(
            box.centerX() - dx, box.centerY() - dy, box.centerX() + dx, box.centerY() + dy,
            AlertPalette.CARD_TOP, AlertPalette.CARD_BOTTOM, Shader.TileMode.CLAMP
        )
    }

    override fun draw(canvas: Canvas) {
        canvas.drawRoundRect(box, radius, radius, fill)
        val inset = stroke / 2
        canvas.drawRoundRect(
            box.left + inset, box.top + inset, box.right - inset, box.bottom - inset, radius - inset, radius - inset, edge
        )
    }

    override fun getOutline(outline: Outline) = outline.setRoundRect(bounds, radius)

    override fun setAlpha(alpha: Int) = Unit
    override fun setColorFilter(colorFilter: ColorFilter?) = Unit

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

internal fun cardBackground(context: Context): Drawable {
    val density = context.resources.displayMetrics.density
    return CardBackground(28 * density, density)
}

internal fun iconBackground(): Drawable = GradientDrawable().apply {
    shape = GradientDrawable.OVAL
    setColor(AlertPalette.ICON_DISC)
}

class ScoreRing @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : View(context, attrs) {
    private val unit = resources.displayMetrics.density * min(resources.configuration.fontScale, MAX_FONT_SCALE)
    private val box = RectF()
    private val core = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = AlertPalette.RING_CORE }
    private val track = band(AlertPalette.RING_TRACK)
    private val arc = band(AlertPalette.RING_ARC)
    private val value = label(R.font.plus_jakarta_sans_bold).apply { letterSpacing = -0.03f }
    private val total = label(R.font.plus_jakarta_sans_semibold)

    var score: Double = 0.0
        set(next) {
            field = next.coerceIn(0.0, 100.0)
            invalidate()
        }

    private fun band(tint: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = BAND * unit
        color = tint
    }

    private fun label(font: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = runCatching { ResourcesCompat.getFont(context, font) }.getOrNull()
        color = AlertPalette.RING_TEXT
        textAlign = Paint.Align.CENTER
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val side = (SIZE * unit).toInt()
        setMeasuredDimension(side, side)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val half = BAND * unit / 2
        box.set(half, half, width - half, height - half)
        canvas.drawOval(box, core)
        canvas.drawOval(box, track)
        canvas.drawArc(box, -90f, (score * 3.6).toFloat(), false, arc)

        val number = RiskDisplay.formatScore(score)
        value.textSize = VALUE_TEXT * unit
        total.textSize = TOTAL_TEXT * unit
        value.textSize *= min(1f, (SIZE - 2 * BAND - 6) * unit / value.measureText(number))
        val middle = width / 2f
        canvas.drawText(number, middle, height / 2f + unit, value)
        canvas.drawText(TOTAL, middle, height / 2f + (TOTAL_TEXT + 1) * unit, total)
    }

    companion object {
        const val VALUE_TEXT = 24f
        const val TOTAL_TEXT = 14f
        private const val SIZE = 68f
        private const val BAND = 4.7f
        private const val MAX_FONT_SCALE = 1.3f
        private const val TOTAL = "/100"
    }
}
