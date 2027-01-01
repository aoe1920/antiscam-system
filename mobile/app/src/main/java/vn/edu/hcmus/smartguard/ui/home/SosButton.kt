package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind

private const val DOCK_SETTLE_MS = 600L

val LocalDockCover = compositionLocalOf { 0 }

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun SosButton(text: String, enabled: Boolean, onSos: () -> Unit, minHeight: Dp = 48.dp) {
    val cover = LocalDockCover.current
    val gap = with(LocalDensity.current) { 8.dp.toPx() }
    val requester = remember { BringIntoViewRequester() }
    var size by remember { mutableStateOf(IntSize.Zero) }
    var keepVisible by remember { mutableStateOf(false) }

    LaunchedEffect(keepVisible, enabled, cover) {
        if (!keepVisible) return@LaunchedEffect
        requester.bringIntoView(Rect(0f, 0f, size.width.toFloat(), size.height + cover + gap))
        if (enabled) {
            delay(DOCK_SETTLE_MS)
            keepVisible = false
        }
    }

    WaterButton(
        text,
        onClick = {
            keepVisible = true
            onSos()
        },
        kind = WaterButtonKind.Danger,
        enabled = enabled,
        minHeight = minHeight,
        modifier = Modifier
            .fillMaxWidth()
            .bringIntoViewRequester(requester)
            .onSizeChanged { size = it }
    )
}
