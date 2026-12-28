package vn.edu.hcmus.smartguard.alert

import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.util.AttributeSet
import android.view.View
import androidx.core.content.res.ResourcesCompat
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.RiskDisplay

private const val CARD_BOTTOM = 0xFF101A2B.toInt()
private const val GLOW_DEPTH = 0.58f
private const val HALO_RING = 0x19FF9482
private const val SLANT = 150.0

private fun slantedGradient(box: RectF, start: Int, end: Int, stop: Float = 1f): Shader {
    val angle = Math.toRadians(SLANT)
    val half = (abs(box.width() * sin(angle)) + abs(box.height() * cos(angle))) / 2
    val dx = (sin(angle) * half).toFloat()
    val dy = (-cos(angle) * half).toFloat()
    return LinearGradient(
        box.centerX() - dx, box.centerY() - dy, box.centerX() + dx, box.centerY() + dy,
        intArrayOf(start, end), floatArrayOf(0f, stop), Shader.TileMode.CLAMP
    )
}

private abstract class PlainDrawable : Drawable() {
    override fun setAlpha(alpha: Int) = Unit
    override fun setColorFilter(colorFilter: ColorFilter?) = Unit

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

private class CardBackground(private val tone: AlertTone, private val radius: Float, private val stroke: Float) : PlainDrawable() {
    private val box = RectF()
    private val base = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = stroke
        color = tone.edge
    }

    override fun onBoundsChange(bounds: Rect) {
        box.set(bounds)
        base.shader = slantedGradient(box, tone.top, CARD_BOTTOM)
        glow.shader = RadialGradient(0f, 0f, 1f, tone.glow, tone.glow and 0x00FFFFFF, Shader.TileMode.CLAMP).apply {
            setLocalMatrix(Matrix().apply {
                setScale(box.width() * tone.glowReach, box.height() * GLOW_DEPTH)
                postTranslate(box.centerX(), box.top)
            })
        }
    }

    override fun draw(canvas: Canvas) {
        canvas.drawRoundRect(box, radius, radius, base)
        canvas.drawRoundRect(box, radius, radius, glow)
        val inset = stroke / 2
        canvas.drawRoundRect(
            box.left + inset, box.top + inset, box.right - inset, box.bottom - inset, radius - inset, radius - inset, edge
        )
    }

    override fun getOutline(outline: Outline) = outline.setRoundRect(bounds, radius)
}

private class HaloBackground(private val tone: AlertTone, private val ring: Float) : PlainDrawable() {
    private val disc = RectF()
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val outer = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = HALO_RING }

    override fun onBoundsChange(bounds: Rect) {
        disc.set(bounds)
        disc.inset(ring, ring)
        fill.shader = slantedGradient(disc, tone.haloStart, tone.haloEnd, tone.haloStop)
    }

    override fun draw(canvas: Canvas) {
        canvas.drawCircle(disc.centerX(), disc.centerY(), disc.width() / 2 + ring, outer)
        canvas.drawCircle(disc.centerX(), disc.centerY(), disc.width() / 2, fill)
    }
}

internal fun cardBackground(context: Context, tone: AlertTone): Drawable {
    val density = context.resources.displayMetrics.density
    return CardBackground(tone, 28 * density, density)
}

internal fun haloBackground(context: Context, tone: AlertTone): Drawable =
    HaloBackground(tone, 5 * context.resources.displayMetrics.density)

class ScoreRing @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : View(context, attrs) {
    private val unit = resources.displayMetrics.density * min(resources.configuration.fontScale, MAX_FONT_SCALE)
    private val box = RectF()
    private val core = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF172336.toInt() }
    private val track = band(0x2BFFFFFF)
    private val arc = band(0xFFFF7379.toInt())
    private val value = label(R.font.plus_jakarta_sans_bold, 0xFFFF858A.toInt()).apply { letterSpacing = -0.044f }
    private val total = label(R.font.plus_jakarta_sans_medium, 0xFFE3E5ED.toInt())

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

    private fun label(font: Int, tint: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = runCatching { ResourcesCompat.getFont(context, font) }.getOrNull()
        color = tint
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
        val room = (SIZE - 2 * BAND - 3) * unit
        val fit = min(1f, room / (value.measureText(number) + total.measureText(TOTAL)))
        value.textSize *= fit
        total.textSize *= fit
        val numberWidth = value.measureText(number)
        val left = (width - numberWidth - total.measureText(TOTAL)) / 2
        val baseline = height / 2f + value.textSize * CAP_HEIGHT / 2
        canvas.drawText(number, left, baseline, value)
        canvas.drawText(TOTAL, left + numberWidth, baseline, total)
    }

    private companion object {
        const val SIZE = 60f
        const val BAND = 4.7f
        const val VALUE_TEXT = 21f
        const val TOTAL_TEXT = 12f
        const val CAP_HEIGHT = 0.7f
        const val MAX_FONT_SCALE = 1.3f
        const val TOTAL = "/100"
    }
}
