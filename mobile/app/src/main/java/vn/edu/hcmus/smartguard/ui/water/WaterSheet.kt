package vn.edu.hcmus.smartguard.ui.water

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.CardHeadingStyle
import vn.edu.hcmus.smartguard.ui.theme.DeepWater
import vn.edu.hcmus.smartguard.ui.theme.DetailStyle
import vn.edu.hcmus.smartguard.ui.theme.SheetTitleStyle
import vn.edu.hcmus.smartguard.ui.theme.Water

private val SheetShape = RoundedCornerShape(36.dp)
private val SheetGap = 8.dp
private val Scrim = Color(0x7304121E)
private val Rise = tween<Float>(durationMillis = 420, easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f))

enum class SheetTone { Glass, Frost }

@Composable
fun WaterSheet(
    title: String,
    onClose: () -> Unit,
    subtitle: String? = null,
    tone: SheetTone = SheetTone.Glass,
    gap: Dp = 16.dp,
    lead: Dp = 20.dp,
    side: Dp = 25.dp,
    tall: Float = 0.72f,
    content: @Composable ColumnScope.() -> Unit
) {
    BackHandler(onBack = onClose)
    val shown = remember { Animatable(0f) }
    LaunchedEffect(Unit) { shown.animateTo(1f, Rise) }
    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val tallest = maxHeight * tall
        Box(
            Modifier
                .matchParentSize()
                .alpha(shown.value)
                .background(Scrim)
                .pointerInput(onClose) { detectTapGestures { onClose() } }
        )
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .statusBarsPadding()
                .windowInsetsPadding(WindowInsets.navigationBars.union(WindowInsets.ime))
                .padding(SheetGap)
                .graphicsLayer {
                    alpha = shown.value
                    translationY = (1f - shown.value) * 72.dp.toPx()
                }
                .heightIn(max = tallest)
                .then(if (tone == SheetTone.Glass) Modifier.glassSheet(SheetShape) else Modifier.frost(SheetShape))
                .pointerInput(Unit) { detectTapGestures { } }
                .semantics { paneTitle = title }
                .padding(start = side, end = if (side > 21.dp) 21.dp else side, top = 21.dp, bottom = 21.dp),
            verticalArrangement = Arrangement.spacedBy(lead)
        ) {
            if (tone == SheetTone.Glass) {
                DeepWater { SheetBody(title, subtitle, gap, tone, onClose, content) }
            } else {
                SheetBody(title, subtitle, gap, tone, onClose, content)
            }
        }
    }
}

@Composable
private fun ColumnScope.SheetBody(
    title: String,
    subtitle: String?,
    gap: Dp,
    tone: SheetTone,
    onClose: () -> Unit,
    content: @Composable ColumnScope.() -> Unit
) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = if (tone == SheetTone.Glass) SheetTitleStyle else CardHeadingStyle, color = Water.Ink, modifier = Modifier.semantics { heading() })
            if (subtitle != null) Text(subtitle, style = DetailStyle, color = Water.Ink2)
        }
        IconButton(
            onClick = onClose,
            modifier = Modifier
                .size(48.dp)
                .background(Water.Now.soft, CircleShape)
                .border(1.5.dp, Water.Now.softEdge, CircleShape)
        ) {
            Icon(WaterIcons.Close, contentDescription = "Đóng", tint = Water.Ink, modifier = Modifier.size(18.dp))
        }
    }
    Column(
        modifier = Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(gap),
        content = content
    )
}
