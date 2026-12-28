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
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.CardHeadingStyle
import vn.edu.hcmus.smartguard.ui.theme.FieldStyle
import vn.edu.hcmus.smartguard.ui.theme.OrbCaptionStyle
import vn.edu.hcmus.smartguard.ui.theme.OrbDigitsStyle
import vn.edu.hcmus.smartguard.ui.theme.TabLabelStyle
import vn.edu.hcmus.smartguard.ui.theme.Water

private val CardShape = RoundedCornerShape(28.dp)

@Composable
fun FrostCard(title: String?, modifier: Modifier = Modifier, gap: Dp = 12.dp, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .frost(CardShape)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(gap)
    ) {
        if (title != null) {
            Text(
                title,
                style = MaterialTheme.typography.titleMedium,
                color = Water.Ink,
                modifier = Modifier.semantics { heading() }
            )
        }
        content()
    }
}

@Composable
fun CardHeading(text: String, modifier: Modifier = Modifier) {
    Text(text, style = CardHeadingStyle, color = Water.Ink, modifier = modifier.semantics { heading() })
}

data class OrbColors(val high: Color, val mid: Color, val low: Color)

val NavyOrb = OrbColors(Color(0xFF1D3573), Color(0xFF101D42), Color(0xFF091024))

enum class WaterButtonKind { Primary, Soft, Danger }

private val NightPrimary = AngleBrush(155f, 0f to Color(0xFFFFEAC0), 1f to Color(0xFFEDB778))
private val DayPrimary = CornerBrush(0.68f, 0.72f, 0f to NavyOrb.low, 0.58f to NavyOrb.mid, 0.94f to NavyOrb.high)
private val DangerFill = Brush.verticalGradient(listOf(Color(0xFFC22A33), Color(0xFFA3202B), Color(0xFF7A1620)))

@Composable
fun Modifier.primaryFill(shape: Shape): Modifier = if (Water.Dark) {
    drawBehind { drawRect(NightPrimary) }
        .innerGlow(shape, Color(0x66A86A34), x = (-3).dp, y = (-4).dp, blur = 6.dp)
        .innerGlow(shape, Color(0xB3FFFFFF), x = 2.dp, y = 2.dp, blur = 5.dp)
} else {
    drawBehind { drawRect(DayPrimary) }
        .innerGlow(shape, Color(0x8A040814), x = (-3).dp, y = (-4).dp, blur = 8.dp)
        .innerGlow(shape, Color(0x857EA8FF), x = 2.dp, y = 2.dp, blur = 7.dp)
}

@Composable
private fun Modifier.buttonFill(kind: WaterButtonKind): Modifier = when (kind) {
    WaterButtonKind.Primary -> primaryFill(CircleShape)
    WaterButtonKind.Soft -> background(Water.Now.soft).border(1.dp, Water.Now.softEdge, CircleShape)
    WaterButtonKind.Danger -> drawBehind { drawRect(DangerFill) }.border(1.dp, Color(0x40FFFFFF), CircleShape)
}

@Composable
fun WaterButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    kind: WaterButtonKind = WaterButtonKind.Primary,
    enabled: Boolean = true,
    minHeight: Dp = 48.dp,
    compact: Boolean = false,
    tint: Color? = null,
    leading: ImageVector? = null,
    trailing: ImageVector? = null
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.97f else 1f,
        animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMedium),
        label = "press"
    )
    val ink = tint ?: when (kind) {
        WaterButtonKind.Primary -> Water.Now.primaryInk
        WaterButtonKind.Soft -> Water.Ink
        WaterButtonKind.Danger -> Color.White
    }
    val style = if (compact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge
    val iconSize = if (compact) 15.dp else 18.dp
    Row(
        modifier = modifier
            .then(if (compact) Modifier.minimumInteractiveComponentSize() else Modifier)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .alpha(if (enabled) 1f else 0.6f)
            .clip(CircleShape)
            .buttonFill(kind)
            .clickable(
                interactionSource = interaction,
                indication = LocalIndication.current,
                enabled = enabled,
                role = Role.Button,
                onClick = onClick
            )
            .heightIn(min = if (compact) 36.dp else minHeight)
            .padding(horizontal = if (compact) 14.dp else 24.dp, vertical = if (compact) 6.dp else 10.dp),
        horizontalArrangement = Arrangement.spacedBy(if (compact) 6.dp else 8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (leading != null) Icon(leading, contentDescription = null, tint = ink, modifier = Modifier.size(iconSize))
        Text(text, style = style, color = ink, textAlign = TextAlign.Center)
        if (trailing != null) Icon(trailing, contentDescription = null, tint = ink, modifier = Modifier.size(iconSize))
    }
}

@Composable
fun WaterLink(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Text(
        text,
        style = MaterialTheme.typography.titleSmall,
        color = Water.Link,
        textDecoration = TextDecoration.Underline,
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .heightIn(min = 36.dp)
            .wrapContentHeight(Alignment.CenterVertically)
    )
}

@Composable
fun WaterPickButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Text(
        text,
        style = MaterialTheme.typography.labelSmall,
        color = Water.Ink,
        modifier = modifier
            .minimumInteractiveComponentSize()
            .alpha(if (enabled) 1f else 0.6f)
            .clip(CircleShape)
            .background(Water.Now.soft)
            .dashedEdge(Water.Ink2.copy(alpha = 0.6f), corner = null)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 9.dp)
    )
}

fun Modifier.dashedEdge(color: Color, corner: Dp?): Modifier = drawBehind {
    val line = 1.dp.toPx()
    val radius = corner?.toPx() ?: (size.height / 2)
    drawRoundRect(
        color = color,
        topLeft = Offset(line / 2, line / 2),
        size = Size(size.width - line, size.height - line),
        cornerRadius = CornerRadius(radius),
        style = Stroke(width = line, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx())))
    )
}

@Composable
fun WaterIconButton(icon: ImageVector, description: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Box(
        modifier = modifier
            .minimumInteractiveComponentSize()
            .size(40.dp)
            .alpha(if (enabled) 1f else 0.6f)
            .clip(CircleShape)
            .background(Water.Now.soft)
            .border(1.dp, Water.Now.softEdge, CircleShape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = Water.Ink, modifier = Modifier.size(18.dp))
    }
}

@Composable
fun WaterToggle(on: Boolean, modifier: Modifier = Modifier) {
    val slide by animateDpAsState(if (on) 24.dp else 0.dp, spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow), label = "toggle")
    val palette = Water.Now
    Box(
        modifier = modifier
            .size(width = 52.dp, height = 28.dp)
            .clip(CircleShape)
            .background(if (on) palette.switchOn else palette.switchOff)
            .border(1.dp, palette.switchEdge, CircleShape)
            .padding(4.dp)
    ) {
        Box(
            Modifier
                .offset(x = slide)
                .size(20.dp)
                .clip(CircleShape)
                .background(if (on) palette.thumb else palette.thumbOff)
        )
    }
}

@Composable
fun Avatar(text: String, modifier: Modifier = Modifier, size: Dp = 42.dp) {
    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .drawBehind { drawRect(DayPrimary) }
            .innerGlow(CircleShape, Color(0x7A7EA8FF), x = 2.dp, y = 1.dp, blur = 5.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text, style = MaterialTheme.typography.titleSmall, color = Color(0xFFF2F6FF), maxLines = 1)
    }
}

@Composable
fun WaterField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    minLines: Int = 1,
    maxLines: Int = minLines,
    isError: Boolean = false,
    leading: ImageVector? = null,
    enabled: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailing: @Composable (() -> Unit)? = null
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        enabled = enabled,
        keyboardOptions = keyboardOptions,
        visualTransformation = visualTransformation,
        trailingIcon = trailing,
        placeholder = placeholder?.let { { Text(it, style = FieldStyle) } },
        leadingIcon = leading?.let { { Icon(it, contentDescription = null, modifier = Modifier.size(18.dp)) } },
        modifier = modifier
            .fillMaxWidth()
            .semantics { contentDescription = label },
        shape = RoundedCornerShape(20.dp),
        singleLine = maxLines == 1,
        minLines = minLines,
        maxLines = maxLines,
        isError = isError,
        textStyle = FieldStyle,
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Water.Ink,
            unfocusedTextColor = Water.Ink,
            errorTextColor = Water.Ink,
            disabledTextColor = Water.Ink2,
            focusedContainerColor = Water.Now.fieldFocus,
            unfocusedContainerColor = Water.Now.field,
            errorContainerColor = Water.Now.field,
            disabledContainerColor = Water.Now.field,
            focusedPlaceholderColor = Water.Now.placeholder,
            unfocusedPlaceholderColor = Water.Now.placeholder,
            errorPlaceholderColor = Water.Now.placeholder,
            disabledPlaceholderColor = Water.Now.placeholder,
            focusedLeadingIconColor = Water.Ink2,
            unfocusedLeadingIconColor = Water.Ink2,
            cursorColor = Water.Link,
            focusedBorderColor = Water.Link,
            unfocusedBorderColor = Water.Now.fieldEdge,
            disabledBorderColor = Water.Now.fieldEdge,
            errorBorderColor = Water.Danger
        )
    )
}

@Composable
fun WaterFormField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    hint: String? = null,
    error: String? = null,
    minLines: Int = 1,
    maxLines: Int = minLines,
    enabled: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailing: @Composable (() -> Unit)? = null
) {
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            label,
            style = MaterialTheme.typography.labelMedium,
            color = Water.Ink,
            modifier = Modifier.clearAndSetSemantics { }
        )
        WaterField(
            value = value,
            onValueChange = onValueChange,
            label = label,
            placeholder = placeholder,
            minLines = minLines,
            maxLines = maxLines,
            isError = error != null,
            enabled = enabled,
            keyboardOptions = keyboardOptions,
            visualTransformation = visualTransformation,
            trailing = trailing
        )
        if (error != null) {
            Text(
                error,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        } else if (hint != null) {
            Text(hint, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        }
    }
}

private val DayHalo = CornerBrush(0.35f, 0.3f, 0f to Color(0xF5FFFFFF), 0.72f to Color(0xC2F3F7FF), 1f to Color(0x94E2EBF8))
private val NightHalo = AngleBrush(140f, 0f to Color(0x54FFD5AE), 0.55f to Color(0x21E29E81), 1f to Color(0x30FFC898))
private val NightFace = CornerBrush(0.7f, 0.78f, 0.15f to Color(0xFF0C0C20), 0.65f to Color(0xFF1B142B), 1f to Color(0xFF6A4252))
private val DaySpot = CornerBrush(0.18f, 0.26f, 0f to Color(0x6BA4C6FF), 0.28f to Color(0x1F5C86EC), 0.56f to Color(0x005C86EC))
private val NightSpot = CornerBrush(0.18f, 0.16f, 0f to Color(0x61FFD6A8), 0.38f to Color(0x00FFD6A8))

@Composable
fun ScoreOrb(
    value: String,
    caption: String,
    colors: OrbColors,
    description: String,
    modifier: Modifier = Modifier,
    size: Dp = 128.dp,
    onClick: (() -> Unit)? = null
) {
    val night = Water.Dark
    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .drawBehind {
                drawRect(if (night) NightHalo else DayHalo)
                if (night) {
                    drawCircle(Color(0xB0FFD5B6), radius = this.size.minDimension / 2 - 0.5.dp.toPx(), style = Stroke(1.dp.toPx()))
                    drawNightGlow(this.size.width * 0.414f)
                }
            },
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .size(size * 0.828f)
                .clip(CircleShape)
                .drawBehind {
                    if (night && colors == NavyOrb) {
                        drawRect(NightFace)
                    } else {
                        drawRect(CornerBrush(0.68f, 0.72f, 0f to colors.low, 0.58f to colors.mid, 0.94f to colors.high))
                    }
                }
                .innerGlow(CircleShape, if (night) Color(0x7AFFC18A) else Color(0x9E7EA8FF), x = 2.dp, y = 1.dp, blur = 7.dp)
                .drawBehind { drawRect(if (night) NightSpot else DaySpot) }
                .then(if (night) Modifier.border(1.dp, Color(0xFFFFEBCB), CircleShape) else Modifier)
                .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClickLabel = "Mở chi tiết", onClick = onClick) else Modifier)
                .semantics(mergeDescendants = true) { contentDescription = description }
                .padding(horizontal = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Text(value, style = OrbDigitsStyle, color = Color(0xFFF0F5FF), maxLines = 1)
            Text(caption, style = OrbCaptionStyle, color = Color(0xE0D6E2F8), textAlign = TextAlign.Center)
        }
    }
}

private fun DrawScope.drawNightGlow(face: Float) {
    val reach = face + 9.dp.toPx()
    drawCircle(
        Brush.radialGradient(
            0f to Color(0xAFFFAE70),
            face / reach to Color(0xAFFFAE70),
            1f to Color(0x00FFAE70),
            center = center,
            radius = reach
        ),
        radius = reach
    )
}

private val DayGlider = Brush.verticalGradient(listOf(Color(0xF2FFFFFF), Color(0xD6ECF2FC)))
private val NightGlider = AngleBrush(155f, 0f to Color(0x3DFFD2AE), 1f to Color(0x0CFCB996))
private val DayBubble = Brush.verticalGradient(listOf(Color(0x3DFFFFFF), Color(0x14FFFFFF)))

@Composable
private fun gliderSkin(): Modifier = if (Water.Dark) {
    Modifier.background(NightGlider).border(1.dp, Color(0x73FFD4B8), CircleShape)
} else {
    Modifier.background(DayGlider)
}

@Composable
private fun bubbleSkin(): Modifier = if (Water.Dark) gliderSkin() else {
    Modifier.background(DayBubble).border(1.dp, Color(0x5CFFFFFF), CircleShape)
}

@Composable
fun WaterSegmented(options: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    val style = MaterialTheme.typography.labelMedium
    SlidingRow(
        weights = options.map { it.length.coerceIn(3, 18) + 5f },
        selected = selected,
        onSelect = onSelect,
        role = Role.RadioButton,
        height = 44.dp,
        padding = 4.dp,
        modifier = modifier.slate(CircleShape),
        glider = gliderSkin()
    ) { index, active ->
        Text(
            options[index],
            style = style,
            color = if (active) Water.Now.gliderInk else Water.OnDark2,
            textAlign = TextAlign.Center,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Immutable
data class WaterTab(val label: String, val icon: ImageVector)

@Composable
fun WaterTabBar(tabs: List<WaterTab>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    SlidingRow(
        weights = tabs.map { 1f },
        selected = selected,
        onSelect = onSelect,
        role = Role.Tab,
        height = 50.dp,
        padding = 5.dp,
        modifier = modifier.glass(CircleShape),
        glider = bubbleSkin()
    ) { index, active ->
        val ink = if (active) Color.White else Water.OnDark2
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Icon(tabs[index].icon, contentDescription = null, tint = ink, modifier = Modifier.size(18.dp))
            Text(
                tabs[index].label,
                style = TabLabelStyle,
                color = ink,
                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun SlidingRow(
    weights: List<Float>,
    selected: Int,
    onSelect: (Int) -> Unit,
    role: Role,
    height: Dp,
    padding: Dp,
    modifier: Modifier,
    glider: Modifier,
    item: @Composable (index: Int, active: Boolean) -> Unit
) {
    val total = weights.sum()
    BoxWithConstraints(modifier = modifier.fillMaxWidth().padding(padding)) {
        val unit = maxWidth / total
        val slide = spring<Dp>(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow)
        val x by animateDpAsState(unit * weights.take(selected).sum(), slide, label = "gliderX")
        val width by animateDpAsState(unit * weights[selected], slide, label = "gliderWidth")
        Box(Modifier.offset(x = x).width(width).height(height).clip(CircleShape).then(glider))
        Row(modifier = Modifier.height(height).selectableGroup()) {
            weights.forEachIndexed { index, weight ->
                val active = index == selected
                Box(
                    modifier = Modifier
                        .width(unit * weight)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .selectable(selected = active, role = role, onClick = { onSelect(index) }),
                    contentAlignment = Alignment.Center
                ) { item(index, active) }
            }
        }
    }
}
