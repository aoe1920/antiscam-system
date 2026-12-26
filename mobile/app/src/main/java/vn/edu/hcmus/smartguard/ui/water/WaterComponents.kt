package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.Water

private val CardShape = RoundedCornerShape(32.dp)

@Composable
fun GlassCard(title: String, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .glass(CardShape)
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            title,
            style = MaterialTheme.typography.titleLarge,
            color = Water.Ink,
            modifier = Modifier.semantics { heading() }
        )
        content()
    }
}

enum class WaterButtonKind { Primary, Outline, Danger }

private val PrimaryFill = Brush.verticalGradient(listOf(Color(0xFFBDF5FF), Color(0xFF6FD9F7)))
private val OutlineFill = Brush.verticalGradient(listOf(Color(0x1FFFFFFF), Color(0x12FFFFFF)))
private val DangerFill = Brush.verticalGradient(listOf(Color(0xFFC9393F), Color(0xFFA3202B), Color(0xFF7A1620)))
private val DropShine = Brush.verticalGradient(0f to Color(0x4DFFFFFF), 0.45f to Color.Transparent)

@Composable
fun WaterButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    kind: WaterButtonKind = WaterButtonKind.Primary,
    enabled: Boolean = true,
    minHeight: Dp = 48.dp
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.97f else 1f,
        animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMedium),
        label = "press"
    )
    val fill = when (kind) {
        WaterButtonKind.Primary -> PrimaryFill
        WaterButtonKind.Outline -> OutlineFill
        WaterButtonKind.Danger -> DangerFill
    }
    val edge = when (kind) {
        WaterButtonKind.Primary -> Color(0xCCFFFFFF)
        WaterButtonKind.Outline -> Color(0x73FFFFFF)
        WaterButtonKind.Danger -> Color(0x66FFFFFF)
    }
    val ink = if (kind == WaterButtonKind.Primary) Water.AccentInk else Water.Ink
    Box(
        modifier = modifier
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .alpha(if (enabled) 1f else 0.5f)
            .clip(CircleShape)
            .background(fill)
            .drawBehind { if (kind != WaterButtonKind.Outline) drawRect(DropShine) }
            .border(1.dp, edge, CircleShape)
            .clickable(
                interactionSource = interaction,
                indication = LocalIndication.current,
                enabled = enabled,
                role = Role.Button,
                onClick = onClick
            )
            .heightIn(min = minHeight)
            .padding(horizontal = 20.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text, style = MaterialTheme.typography.labelLarge, color = ink, textAlign = TextAlign.Center)
    }
}

@Composable
fun WaterTextField(value: String, onValueChange: (String) -> Unit, label: String, modifier: Modifier = Modifier) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(24.dp),
        maxLines = 4,
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Water.Ink,
            unfocusedTextColor = Water.Ink,
            focusedLabelColor = Water.Ink,
            unfocusedLabelColor = Water.Ink2,
            cursorColor = Water.Accent,
            focusedBorderColor = Water.Accent,
            unfocusedBorderColor = Color(0x80FFFFFF)
        )
    )
}

@Composable
fun StatusOrb(value: String, caption: String, colors: OrbColors, description: String, modifier: Modifier = Modifier, size: Dp = 168.dp) {
    Box(
        modifier = modifier
            .size(size)
            .drawBehind {
                drawCircle(
                    Brush.radialGradient(
                        0f to Color(0xF5FFFFFF),
                        0.72f to Color(0xC2F3F7FF),
                        1f to Color(0x94E2EBF8),
                        center = Offset(this.size.width * 0.35f, this.size.height * 0.3f),
                        radius = this.size.width * 0.8f
                    )
                )
                val face = this.size.minDimension * 0.4f
                drawCircle(
                    Brush.radialGradient(
                        0f to colors.low,
                        0.58f to colors.mid,
                        1f to colors.high,
                        center = Offset(this.size.width * 0.62f, this.size.height * 0.66f),
                        radius = face * 1.7f
                    ),
                    radius = face
                )
                drawCircle(
                    Brush.radialGradient(
                        colors = listOf(Color(0x59FFFFFF), Color.Transparent),
                        center = Offset(this.size.width * 0.3f, this.size.height * 0.24f),
                        radius = face * 0.8f
                    ),
                    radius = face
                )
            }
            .semantics(mergeDescendants = true) { contentDescription = description },
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(size * 0.64f)) {
            Text(value, style = MaterialTheme.typography.displayMedium, color = Water.Ink, maxLines = 1)
            Text(caption, style = MaterialTheme.typography.labelSmall, color = Water.Ink, textAlign = TextAlign.Center)
        }
    }
}

data class OrbColors(val high: Color, val mid: Color, val low: Color)

val NavyOrb = OrbColors(Color(0xFF1D3573), Color(0xFF101D42), Color(0xFF091024))

data class WaterTab(val label: String, val icon: ImageVector)

private val TabHeight = 52.dp

@Composable
fun WaterTabBar(tabs: List<WaterTab>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .glass(CircleShape)
            .padding(6.dp)
    ) {
        val slot = maxWidth / (tabs.size + 1)
        val bubbleX by animateDpAsState(
            targetValue = slot * selected,
            animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessLow),
            label = "bubble"
        )
        Box(
            modifier = Modifier
                .offset(x = bubbleX)
                .width(slot * 2)
                .height(TabHeight)
                .clip(CircleShape)
                .background(Brush.verticalGradient(listOf(Color(0x3DFFFFFF), Color(0x14FFFFFF))))
                .border(1.dp, Color(0x47FFFFFF), CircleShape)
        )
        Row(modifier = Modifier.height(TabHeight).selectableGroup()) {
            tabs.forEachIndexed { index, tab ->
                val active = index == selected
                Row(
                    modifier = Modifier
                        .width(if (active) slot * 2 else slot)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .selectable(selected = active, role = Role.Tab, onClick = { onSelect(index) }),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        tab.icon,
                        contentDescription = if (active) null else tab.label,
                        tint = Water.Ink,
                        modifier = Modifier.size(22.dp)
                    )
                    if (active) {
                        Text(
                            tab.label,
                            style = MaterialTheme.typography.labelLarge,
                            color = Water.Ink,
                            maxLines = 1,
                            modifier = Modifier.padding(start = 8.dp)
                        )
                    }
                }
            }
        }
    }
}
