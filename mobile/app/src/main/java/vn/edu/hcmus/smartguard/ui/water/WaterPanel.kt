package vn.edu.hcmus.smartguard.ui.water

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.DeepWater

private val PanelShape = RoundedCornerShape(26.dp)
private val PanelTop = 69.dp
private val PanelEase = tween<Float>(durationMillis = 300, easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f))

@Composable
fun WaterPanel(
    label: String,
    onClose: () -> Unit,
    edge: Dp = 12.dp,
    width: Dp? = null,
    gap: Dp = 14.dp,
    content: @Composable ColumnScope.() -> Unit
) {
    BackHandler(onBack = onClose)
    val shown = remember { Animatable(0f) }
    LaunchedEffect(Unit) { shown.animateTo(1f, PanelEase) }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .pointerInput(onClose) { detectTapGestures { onClose() } }
            .safeDrawingPadding()
    ) {
        Column(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(start = edge, end = edge, top = PanelTop, bottom = 104.dp)
                .then(if (width == null) Modifier.fillMaxWidth() else Modifier.width(width))
                .graphicsLayer {
                    alpha = shown.value
                    translationY = (1f - shown.value) * 10.dp.toPx()
                }
                .glassSheet(PanelShape)
                .pointerInput(Unit) { detectTapGestures { } }
                .semantics { paneTitle = label }
                .verticalScroll(rememberScrollState())
                .padding(start = 19.dp, end = 19.dp, top = 17.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(gap)
        ) { DeepWater { content() } }
    }
}
