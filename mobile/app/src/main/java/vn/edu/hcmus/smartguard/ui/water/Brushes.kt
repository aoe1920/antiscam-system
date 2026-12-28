package vn.edu.hcmus.smartguard.ui.water

import android.graphics.Matrix
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.center
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.LinearGradientShader
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.RadialGradientShader
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin

private const val GLOW_STEPS = 6

class AngleBrush(degrees: Float, private vararg val stops: Pair<Float, Color>) : ShaderBrush() {
    private val dx = sin(Math.toRadians(degrees.toDouble())).toFloat()
    private val dy = -cos(Math.toRadians(degrees.toDouble())).toFloat()

    override fun createShader(size: Size): Shader {
        val half = (abs(size.width * dx) + abs(size.height * dy)) / 2
        val reach = Offset(dx * half, dy * half)
        return LinearGradientShader(
            from = size.center - reach,
            to = size.center + reach,
            colors = stops.map { it.second },
            colorStops = stops.map { it.first }
        )
    }
}

class CornerBrush(private val x: Float, private val y: Float, private vararg val stops: Pair<Float, Color>) : ShaderBrush() {
    override fun createShader(size: Size): Shader {
        val center = Offset(size.width * x, size.height * y)
        val reach = hypot(max(center.x, size.width - center.x), max(center.y, size.height - center.y))
        return RadialGradientShader(
            center = center,
            radius = max(reach, 1f),
            colors = stops.map { it.second },
            colorStops = stops.map { it.first }
        )
    }
}

class ShineBrush(
    private val x: Float,
    private val width: Float,
    private val height: Float,
    private val color: Color,
    private val end: Float
) : ShaderBrush() {
    override fun createShader(size: Size): Shader {
        val shader = RadialGradientShader(
            center = Offset.Zero,
            radius = 1f,
            colors = listOf(color, color.copy(alpha = 0f)),
            colorStops = listOf(0f, end)
        )
        shader.setLocalMatrix(Matrix().apply {
            setScale(max(size.width * width, 1f), max(size.height * height, 1f))
            postTranslate(size.width * x, 0f)
        })
        return shader
    }
}

fun Modifier.innerGlow(shape: Shape, color: Color, x: Dp, y: Dp, blur: Dp): Modifier = drawWithCache {
    val edge = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawWithCache)) }
    val moved = Path().apply { addPath(edge, Offset(x.toPx(), y.toPx())) }
    val spill = Path().apply { op(edge, moved, PathOperation.Difference) }
    val step = color.copy(alpha = color.alpha * 0.6f / GLOW_STEPS)
    val strokes = List(GLOW_STEPS) { Stroke(width = blur.toPx() * 2 * (it + 1) / GLOW_STEPS) }
    onDrawBehind {
        drawPath(spill, color)
        strokes.forEach { drawPath(moved, step, style = it) }
    }
}
