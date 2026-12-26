package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import kotlin.math.max
import kotlin.math.roundToInt
import vn.edu.hcmus.smartguard.R

private class LakeBackdrop(val blurred: ImageBitmap) {
    var size by mutableStateOf(IntSize.Zero)
}

private val LocalLakeBackdrop = staticCompositionLocalOf<LakeBackdrop?> { null }

private const val LAKE_FOCUS_Y = 0.48f

private val LakeVeil = Brush.verticalGradient(
    0f to Color(0x24EEF3FC),
    0.38f to Color(0x14FFE8D4),
    0.54f to Color(0x24687EA0),
    1f to Color(0x3D26344C)
)

private val GlassTint = Brush.linearGradient(
    0f to Color(0xD61F4C68),
    0.55f to Color(0xD60C2E46),
    1f to Color(0xDB082438)
)

private val GlassEdge = Brush.verticalGradient(listOf(Color(0x73FFFFFF), Color(0x26FFFFFF)))

private fun DrawScope.drawLake(image: ImageBitmap, area: Size, origin: Offset) {
    if (area.width <= 0f || area.height <= 0f) return
    val scale = max(area.width / image.width, area.height / image.height)
    val width = image.width * scale
    val height = image.height * scale
    drawImage(
        image = image,
        dstOffset = IntOffset(
            ((area.width - width) / 2 - origin.x).roundToInt(),
            ((area.height - height) * LAKE_FOCUS_Y - origin.y).roundToInt()
        ),
        dstSize = IntSize(width.roundToInt(), height.roundToInt())
    )
}

@Composable
fun WaterBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val resources = LocalContext.current.resources
    val lake = remember(resources) { ImageBitmap.imageResource(resources, R.drawable.bg_lake) }
    val backdrop = remember(resources) { LakeBackdrop(ImageBitmap.imageResource(resources, R.drawable.bg_lake_blur)) }
    CompositionLocalProvider(LocalLakeBackdrop provides backdrop) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .onSizeChanged { backdrop.size = it }
                .drawBehind {
                    drawLake(lake, size, Offset.Zero)
                    drawRect(LakeVeil)
                },
            content = content
        )
    }
}

fun Modifier.glass(shape: Shape): Modifier = composed {
    val backdrop = LocalLakeBackdrop.current
    var position by remember { mutableStateOf(Offset.Zero) }
    this
        .onGloballyPositioned { position = it.positionInRoot() }
        .clip(shape)
        .drawBehind {
            if (backdrop != null) drawLake(backdrop.blurred, backdrop.size.toSize(), position)
            drawRect(GlassTint)
            drawRect(
                Brush.radialGradient(
                    colors = listOf(Color(0x24FFFFFF), Color.Transparent),
                    center = Offset(size.width * 0.18f, 0f),
                    radius = max(size.width * 0.8f, 1f)
                )
            )
        }
        .border(1.dp, GlassEdge, shape)
}
