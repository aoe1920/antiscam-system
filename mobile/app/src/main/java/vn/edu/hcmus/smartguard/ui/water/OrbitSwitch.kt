package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private val Turn = tween<Float>(durationMillis = 620, easing = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f))
private val SunInk = Color(0xFFFFF4DD)
private val MoonInk = Color(0xFFFFDAA2)

@Composable
fun OrbitSwitch(dark: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, size: Dp = 44.dp) {
    val night by animateFloatAsState(if (dark) 1f else 0f, Turn, label = "orbit")
    Box(
        modifier = modifier
            .size(size)
            .orbitGlass(CircleShape)
            .toggleable(value = dark, role = Role.Switch, onValueChange = onChange)
            .semantics { contentDescription = "Chế độ tối" }
            .drawBehind { drawOrbit(35f + 180f * night) },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            WaterIcons.OrbitSun,
            contentDescription = null,
            tint = SunInk,
            modifier = Modifier.size(size * 0.44f).graphicsLayer {
                alpha = 1f - night
                rotationZ = 90f * night
                scaleX = 1f - 0.6f * night
                scaleY = scaleX
            }
        )
        Icon(
            WaterIcons.OrbitMoon,
            contentDescription = null,
            tint = MoonInk,
            modifier = Modifier.size(size * 0.44f).graphicsLayer {
                alpha = night
                rotationZ = -95f * (1f - night)
                scaleX = 0.4f + 0.6f * night
                scaleY = scaleX
            }
        )
    }
}

private fun DrawScope.drawOrbit(angle: Float) {
    val inset = size.width * 0.12f
    val ring = size.width - inset * 2
    val line = 1.dp.toPx()
    val top = Offset(center.x, inset + line / 2)
    rotate(angle) {
        drawCircle(Color(0x22FFFFFF), radius = (ring - line) / 2, style = Stroke(line))
        drawArc(
            color = Color(0x99FFFFFF),
            startAngle = -135f,
            sweepAngle = 90f,
            useCenter = false,
            topLeft = Offset(inset + line / 2, inset + line / 2),
            size = Size(ring - line, ring - line),
            style = Stroke(line)
        )
        val dot = ring * 0.055f
        val glow = dot + 3.5.dp.toPx()
        drawCircle(Brush.radialGradient(listOf(Color(0x99FFE6A9), Color(0x00FFE6A9)), center = top, radius = glow), radius = glow, center = top)
        drawCircle(Color(0xFFFFF3D2), radius = dot, center = top)
    }
}
