package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import kotlin.math.max

internal object LakeFrame {
    const val MOON_TOP_DP = 122f
    private const val VEIL_END_DP = 120f

    fun cover(image: Size, area: Size, focusX: Float, focusY: Float): Rect {
        val scale = max(area.width / image.width, area.height / image.height)
        val shown = Size(image.width * scale, image.height * scale)
        return Rect(Offset((area.width - shown.width) * focusX, (area.height - shown.height) * focusY), shown)
    }

    fun day(image: Size, area: Size): Rect = cover(image, area, 0.5f, 0.48f)

    fun night(image: Size, area: Size, top: Float, density: Float): Rect {
        if (area.width > area.height) return cover(image, area, 0.1f, 0.5f)
        val shown = Size(image.width * area.height / image.height, area.height)
        val y = top + MOON_TOP_DP * density - area.height * 0.3f
        return Rect(Offset((area.width - shown.width) * 0.06f, y.coerceAtMost(0f)), shown)
    }

    fun nightVeil(area: Size, top: Float, density: Float): Pair<Float, Float> {
        val start = area.height * 0.6f
        val end = top + VEIL_END_DP * density + area.height * 0.7f
        val bottom = night(area, area, top, density).bottom
        return start to minOf(end, bottom).coerceAtLeast(start + 1f)
    }
}
