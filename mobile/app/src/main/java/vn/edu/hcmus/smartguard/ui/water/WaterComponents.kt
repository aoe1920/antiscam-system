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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.OrbDigitsStyle
import vn.edu.hcmus.smartguard.ui.theme.Water

private val CardShape = RoundedCornerShape(28.dp)

@Composable
fun FrostCard(title: String?, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .frost(CardShape)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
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

enum class WaterButtonKind { Primary, Soft, Danger }

private val SoftFill = Color(0x99FFFFFF)

private fun DrawScope.fillButton(kind: WaterButtonKind) {
    when (kind) {
        WaterButtonKind.Primary -> drawRect(
            Brush.radialGradient(
                0f to NavyOrb.low,
                0.58f to NavyOrb.mid,
                1f to NavyOrb.high,
                center = Offset(size.width * 0.68f, size.height * 0.72f),
                radius = size.width * 0.75f
            )
        )
        WaterButtonKind.Soft -> drawRect(SoftFill)
        WaterButtonKind.Danger -> drawRect(
            Brush.verticalGradient(listOf(Color(0xFFC22A33), Color(0xFFA3202B), Color(0xFF7A1620)))
        )
    }
}

@Composable
fun WaterButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    kind: WaterButtonKind = WaterButtonKind.Primary,
    enabled: Boolean = true,
    minHeight: Dp = 48.dp,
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
    val edge = if (kind == WaterButtonKind.Soft) Color(0xC7FFFFFF) else Color(0x40FFFFFF)
    val ink = if (kind == WaterButtonKind.Soft) Water.Ink else Water.OnDark
    Row(
        modifier = modifier
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .alpha(if (enabled) 1f else 0.6f)
            .clip(CircleShape)
            .drawBehind { fillButton(kind) }
            .border(1.dp, edge, CircleShape)
            .clickable(
                interactionSource = interaction,
                indication = LocalIndication.current,
                enabled = enabled,
                role = Role.Button,
                onClick = onClick
            )
            .heightIn(min = minHeight)
            .padding(horizontal = 18.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (leading != null) Icon(leading, contentDescription = null, tint = ink, modifier = Modifier.size(18.dp))
        Text(text, style = MaterialTheme.typography.labelLarge, color = ink, textAlign = TextAlign.Center)
        if (trailing != null) Icon(trailing, contentDescription = null, tint = ink, modifier = Modifier.size(18.dp))
    }
}

val LocalFieldBorder = staticCompositionLocalOf { Color(0xD9FFFFFF) }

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
        placeholder = placeholder?.let { { Text(it, style = MaterialTheme.typography.bodyMedium) } },
        leadingIcon = leading?.let { { Icon(it, contentDescription = null, modifier = Modifier.size(18.dp)) } },
        modifier = modifier
            .fillMaxWidth()
            .semantics { contentDescription = label },
        shape = RoundedCornerShape(20.dp),
        singleLine = maxLines == 1,
        minLines = minLines,
        maxLines = maxLines,
        isError = isError,
        textStyle = MaterialTheme.typography.bodyMedium,
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Water.Ink,
            unfocusedTextColor = Water.Ink,
            errorTextColor = Water.Ink,
            focusedContainerColor = Color(0xB3FFFFFF),
            unfocusedContainerColor = Color(0x9EFFFFFF),
            errorContainerColor = Color(0x9EFFFFFF),
            focusedPlaceholderColor = Water.Ink2,
            unfocusedPlaceholderColor = Water.Ink2,
            errorPlaceholderColor = Water.Ink2,
            focusedLeadingIconColor = Water.Ink2,
            unfocusedLeadingIconColor = Water.Ink2,
            cursorColor = Water.Link,
            focusedBorderColor = Water.Link,
            unfocusedBorderColor = LocalFieldBorder.current,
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
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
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
                style = MaterialTheme.typography.labelSmall,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        } else if (hint != null) {
            Text(hint, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        }
    }
}

data class OrbColors(val high: Color, val mid: Color, val low: Color)

val NavyOrb = OrbColors(Color(0xFF1D3573), Color(0xFF101D42), Color(0xFF091024))

@Composable
fun ScoreOrb(value: String, caption: String, colors: OrbColors, description: String, modifier: Modifier = Modifier, size: Dp = 132.dp) {
    Box(
        modifier = modifier
            .size(size)
            .drawBehind { drawOrb(colors) }
            .semantics(mergeDescendants = true) { contentDescription = description },
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(size * 0.68f)) {
            Text(value, style = OrbDigitsStyle, color = Water.OnDark, maxLines = 1)
            Text(caption, style = MaterialTheme.typography.labelSmall, color = Water.OnDark2, textAlign = TextAlign.Center)
        }
    }
}

private fun DrawScope.drawOrb(colors: OrbColors) {
    val width = size.width
    fun at(x: Float, y: Float) = Offset(width * x, width * y)
    drawCircle(
        Brush.radialGradient(
            0f to Color(0xF5FFFFFF),
            0.72f to Color(0xC2F3F7FF),
            1f to Color(0x94E2EBF8),
            center = at(0.35f, 0.3f),
            radius = width * 0.9f
        )
    )
    val face = width * 0.415f
    drawCircle(
        Brush.radialGradient(
            0f to colors.low,
            0.58f to colors.mid,
            0.94f to colors.high,
            center = at(0.65f, 0.68f),
            radius = face * 2f
        ),
        radius = face
    )
    drawCircle(
        Brush.radialGradient(
            0f to Color.Transparent,
            0.8f to Color.Transparent,
            1f to Color(0x80A4C6FF),
            center = at(0.53f, 0.52f),
            radius = face * 1.06f
        ),
        radius = face
    )
    drawCircle(
        Brush.radialGradient(
            0f to Color(0x59A4C6FF),
            0.5f to Color(0x1F5C86EC),
            1f to Color.Transparent,
            center = at(0.24f, 0.3f),
            radius = face * 0.95f
        ),
        radius = face
    )
}

@Composable
fun WaterSegmented(options: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    SlidingRow(
        options = options,
        selected = selected,
        onSelect = onSelect,
        role = Role.RadioButton,
        height = 48.dp,
        modifier = modifier.slate(CircleShape),
        glider = Modifier.background(Brush.verticalGradient(listOf(Color(0xF2FFFFFF), Color(0xD6ECF2FC)))),
        selectedInk = Water.Ink
    )
}

@Composable
fun WaterTabBar(tabs: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    SlidingRow(
        options = tabs,
        selected = selected,
        onSelect = onSelect,
        role = Role.Tab,
        height = 52.dp,
        modifier = modifier.glass(CircleShape),
        glider = Modifier
            .background(Brush.verticalGradient(listOf(Color(0x14FFFFFF), Color(0x0AFFFFFF))))
            .border(1.dp, Color(0x47FFFFFF), CircleShape),
        selectedInk = Water.OnDark
    )
}

@Composable
private fun SlidingRow(
    options: List<String>,
    selected: Int,
    onSelect: (Int) -> Unit,
    role: Role,
    height: Dp,
    modifier: Modifier,
    glider: Modifier,
    selectedInk: Color
) {
    val weights = options.map { it.length.coerceIn(5, 10) + 3f }
    val total = weights.sum()
    BoxWithConstraints(modifier = modifier.fillMaxWidth().padding(5.dp)) {
        val unit = maxWidth / total
        val x by animateDpAsState(
            targetValue = unit * weights.take(selected).sum(),
            animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow),
            label = "glider"
        )
        Box(Modifier.offset(x = x).width(unit * weights[selected]).height(height).clip(CircleShape).then(glider))
        Row(modifier = Modifier.height(height).selectableGroup()) {
            options.forEachIndexed { index, label ->
                val active = index == selected
                Box(
                    modifier = Modifier
                        .width(unit * weights[index])
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .selectable(selected = active, role = role, onClick = { onSelect(index) }),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        label,
                        style = MaterialTheme.typography.labelMedium,
                        color = if (active) selectedInk else Water.OnDark2,
                        textAlign = TextAlign.Center,
                        maxLines = 2
                    )
                }
            }
        }
    }
}
