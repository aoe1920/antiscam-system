package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density

private const val TIGHT_WIDTH = 350f

internal fun isTight(screenWidthDp: Int, fontScale: Float): Boolean = screenWidthDp / fontScale < TIGHT_WIDTH

@Composable
fun tightRoom(): Boolean = LocalConfiguration.current.let { isTight(it.screenWidthDp, it.fontScale) }

@Composable
fun CappedText(max: Float = 1.2f, content: @Composable () -> Unit) {
    val density = LocalDensity.current
    CompositionLocalProvider(
        LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(max)),
        content = content
    )
}
