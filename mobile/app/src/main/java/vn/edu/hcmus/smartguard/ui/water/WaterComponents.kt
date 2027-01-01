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
import androidx.compose.foundation.interaction.collectIsFocusedAsState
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
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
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
            .padding(19.dp),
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
    compact: Boolean = false,
    minHeight: Dp = if (compact) 34.dp else 48.dp,
    textSize: TextUnit = TextUnit.Unspecified,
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
    val iconSize = when {
        compact -> 15.dp
        leading != null -> 16.dp
        else -> 18.dp
    }
    val side = if (leading == null) 24.dp else 21.dp
    Row(
        modifier = modifier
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
            .heightIn(min = minHeight)
            .padding(
                start = if (compact) (if (leading == null) 15.dp else 12.dp) else side,
                end = if (compact) 15.dp else side,
                top = if (compact) 5.dp else 10.dp,
                bottom = if (compact) 5.dp else 10.dp
            ),
        horizontalArrangement = Arrangement.spacedBy(if (compact || leading != null) 6.dp else 8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (leading != null) Icon(leading, contentDescription = null, tint = ink, modifier = Modifier.size(iconSize))
        Text(text, style = style, fontSize = textSize, color = ink, textAlign = TextAlign.Center)
        if (trailing != null) Icon(trailing, contentDescription = null, tint = ink, modifier = Modifier.size(iconSize))
    }
}

@Composable
fun WaterLink(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, small: Boolean = false) {
    Text(
        text,
        style = if (small) MaterialTheme.typography.labelMedium else MaterialTheme.typography.titleSmall,
        color = Water.Link,
        textDecoration = TextDecoration.Underline,
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
    )
}

@Composable
fun WaterPickButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Text(
        text,
        style = MaterialTheme.typography.labelSmall,
        color = Water.Ink,
        modifier = modifier
            .alpha(if (enabled) 1f else 0.6f)
            .clip(CircleShape)
            .background(Water.Now.soft)
            .dashedEdge(Water.Ink2.copy(alpha = 0.6f), corner = null)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = 17.dp, vertical = 10.dp)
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

private val FieldShape = RoundedCornerShape(20.dp)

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
    pill: Boolean = false,
    enabled: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailing: @Composable (() -> Unit)? = null
) {
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    val palette = Water.Now
    val shape = if (pill) CircleShape else FieldShape
    val style = if (pill) MaterialTheme.typography.bodyMedium else FieldStyle
    val edge = when {
        isError -> Water.Danger
        focused -> Water.Link
        else -> palette.fieldEdge
    }
    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        enabled = enabled,
        keyboardOptions = keyboardOptions,
        visualTransformation = visualTransformation,
        interactionSource = interaction,
        singleLine = maxLines == 1,
        minLines = minLines,
        maxLines = maxLines,
        textStyle = style.copy(color = if (enabled) Water.Ink else Water.Ink2),
        cursorBrush = SolidColor(Water.Link),
        modifier = modifier
            .fillMaxWidth()
            .semantics {
                contentDescription = label
                if (isError) error("Chưa hợp lệ")
            }
    ) { inner ->
        Row(
            modifier = Modifier
                .clip(shape)
                .background(if (focused) palette.fieldFocus else palette.field)
                .border(if (focused || isError) 2.dp else 1.dp, edge, shape)
                .heightIn(min = if (pill) 40.dp else 54.dp)
                .padding(start = if (pill) 15.dp else 17.dp, end = if (trailing != null) 4.dp else if (pill) 15.dp else 17.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (leading != null) Icon(leading, contentDescription = null, tint = Water.Ink2, modifier = Modifier.size(15.dp))
            Box(Modifier.weight(1f).padding(vertical = if (pill) 4.dp else 15.dp)) {
                if (value.isEmpty() && placeholder != null) {
                    Text(
                        placeholder,
                        style = style,
                        color = palette.placeholder,
                        maxLines = maxLines,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.clearAndSetSemantics { }
                    )
                }
                inner()
            }
            trailing?.invoke()
        }
    }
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
    glow: Color? = null,
    onClick: (() -> Unit)? = null
) {
    val night = Water.Dark
    val lit = night && glow == null
    Box(
        modifier = modifier
            .size(size)
            .drawBehind {
                drawCircle(if (night) NightHalo else DayHalo)
                if (night) drawCircle(Color(0xB0FFD5B6), radius = this.size.minDimension / 2 - 0.5.dp.toPx(), style = Stroke(1.dp.toPx()))
                val face = this.size.width * 0.414f
                if (glow != null) drawSoftGlow(face, glow) else if (night) drawNightGlow(face)
            },
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .size(size * 0.828f)
                .clip(CircleShape)
                .drawBehind {
                    if (lit) {
                        drawRect(NightFace)
                    } else {
                        drawRect(CornerBrush(0.68f, 0.72f, 0f to colors.low, 0.58f to colors.mid, 0.94f to colors.high))
                    }
                }
                .then(
                    if (glow == null) Modifier.innerGlow(CircleShape, if (night) Color(0x7AFFC18A) else Color(0x9E7EA8FF), x = 2.dp, y = 1.dp, blur = 7.dp) else Modifier
                )
                .drawBehind { drawRect(if (night) NightSpot else DaySpot) }
                .then(if (lit) Modifier.border(1.dp, Color(0xFFFFEBCB), CircleShape) else Modifier)
                .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClickLabel = "Mở chi tiết", onClick = onClick) else Modifier)
                .semantics(mergeDescendants = true) { contentDescription = description }
                .padding(horizontal = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            CappedText {
                Text(value, style = OrbDigitsStyle, color = Color(0xFFF0F5FF), maxLines = 1)
                Text(caption, style = OrbCaptionStyle, color = Color(0xE0D6E2F8), textAlign = TextAlign.Center)
            }
        }
    }
}

private fun DrawScope.drawSoftGlow(face: Float, glow: Color) {
    val reach = face + 34.dp.toPx()
    fun stop(share: Float, strength: Float) = (face + (reach - face) * share) / reach to glow.copy(alpha = glow.alpha * strength)
    drawCircle(
        Brush.radialGradient(
            0f to glow.copy(alpha = glow.alpha * 0.5f),
            stop(0f, 0.5f),
            stop(0.25f, 0.31f),
            stop(0.5f, 0.16f),
            stop(0.75f, 0.06f),
            1f to glow.copy(alpha = 0f),
            center = center,
            radius = reach
        ),
        radius = reach
    )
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
    CappedText {
        val style = MaterialTheme.typography.titleSmall
        val measurer = rememberTextMeasurer()
        val density = LocalDensity.current
        val natural = remember(options, style, density) {
            options.map { with(density) { measurer.measure(it, style, maxLines = 1).size.width.toDp() } + 24.dp }
        }
        SlidingRow(
            natural = natural,
            selected = selected,
            onSelect = onSelect,
            role = Role.RadioButton,
            height = 40.dp,
            gap = 4.dp,
            modifier = modifier.slate(CircleShape),
            glider = gliderSkin()
        ) { index, active ->
            Text(
                options[index],
                style = style,
                color = if (active) Water.Now.gliderInk else Water.OnDark2,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

internal fun shareWidth(natural: List<Dp>, room: Dp): List<Dp> {
    val total = natural.fold(0.dp) { sum, width -> sum + width }
    if (total <= 0.dp || room <= 0.dp) return natural.map { 0.dp }
    if (total > room) return natural.map { it * (room / total) }
    val extra = (room - total) / natural.size
    return natural.map { it + extra }
}

@Immutable
data class WaterTab(val label: String, val icon: ImageVector)

@Composable
fun WaterTabBar(tabs: List<WaterTab>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    CappedText {
        val measurer = rememberTextMeasurer()
        val density = LocalDensity.current
        val natural = remember(tabs, density) {
            tabs.map { with(density) { measurer.measure(it.label, TabLabelStyle, maxLines = 1).size.width.toDp() } + 20.dp }
        }
        SlidingRow(
            natural = natural,
            selected = selected,
            onSelect = onSelect,
            role = Role.Tab,
            height = 50.dp,
            gap = 2.dp,
            modifier = modifier.glass(CircleShape),
            glider = bubbleSkin()
        ) { index, active ->
            val ink = if (active) Color.White else Water.OnDark2
            Column(
                modifier = Modifier.padding(horizontal = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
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
}

@Composable
private fun SlidingRow(
    natural: List<Dp>,
    selected: Int,
    onSelect: (Int) -> Unit,
    role: Role,
    height: Dp,
    gap: Dp,
    modifier: Modifier,
    glider: Modifier,
    item: @Composable (index: Int, active: Boolean) -> Unit
) {
    BoxWithConstraints(modifier = modifier.fillMaxWidth().padding(6.dp)) {
        val widths = shareWidth(natural, maxWidth - gap * (natural.size - 1))
        val slide = spring<Dp>(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow)
        val start = widths.take(selected.coerceAtLeast(0)).fold(0.dp) { sum, width -> sum + width + gap }
        val x by animateDpAsState(start, slide, label = "gliderX")
        val width by animateDpAsState(widths[selected.coerceAtLeast(0)], slide, label = "gliderWidth")
        if (selected >= 0) Box(Modifier.offset(x = x).width(width).height(height).clip(CircleShape).then(glider))
        Row(
            modifier = Modifier.height(height).selectableGroup(),
            horizontalArrangement = Arrangement.spacedBy(gap)
        ) {
            widths.forEachIndexed { index, own ->
                val active = index == selected
                Box(
                    modifier = Modifier
                        .width(own)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .selectable(selected = active, role = role, onClick = { onSelect(index) }),
                    contentAlignment = Alignment.Center
                ) { item(index, active) }
            }
        }
    }
}
