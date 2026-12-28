package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBars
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import kotlin.math.roundToInt
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.ui.theme.Water

private val NightWater = Color(0xFF0A0C20)

private val DayVeil = Brush.verticalGradient(
    0f to Color(0x24EEF3FC),
    0.38f to Color(0x14FFE8D4),
    0.54f to Color(0x24687EA0),
    1f to Color(0x3D26344C)
)

private class Lake(
    val night: Boolean,
    val sharp: ImageBitmap,
    val blurred: ImageBitmap,
    val top: Float,
    val area: () -> IntSize
) {
    fun DrawScope.paint(image: ImageBitmap, area: Size) {
        if (area.width <= 0f || area.height <= 0f) return
        val source = Size(image.width.toFloat(), image.height.toFloat())
        if (!night) {
            place(image, LakeFrame.day(source, area))
            return
        }
        drawRect(NightWater, size = area)
        place(image, LakeFrame.night(source, area, top, density))
        if (area.width > area.height) return
        val (start, end) = LakeFrame.nightVeil(area, top, density)
        drawRect(
            Brush.verticalGradient(0f to Color.Transparent, 1f to NightWater, startY = start, endY = end),
            topLeft = Offset(0f, start),
            size = Size(area.width, area.height - start)
        )
    }

    private fun DrawScope.place(image: ImageBitmap, rect: Rect) = drawImage(
        image = image,
        dstOffset = IntOffset(rect.left.roundToInt(), rect.top.roundToInt()),
        dstSize = IntSize(rect.width.roundToInt(), rect.height.roundToInt())
    )
}

private val LocalLake = staticCompositionLocalOf<Lake?> { null }

private class Surface(
    val tint: Brush,
    val edge: Color,
    val shine: Brush? = null,
    val elevation: Dp = 0.dp,
    val shadow: Color = Color(0x99121E38),
    val rim: Color = Color.Transparent
)

private val DayFrost = Surface(
    tint = AngleBrush(135f, 0f to Color(0xC7FFFFFF), 0.52f to Color(0x9EF4F8FF), 1f to Color(0x85E3ECF9)),
    edge = Color(0xB8FFFFFF),
    elevation = 10.dp,
    rim = Color(0x8CFFFFFF)
)
private val DayGlass = Surface(
    tint = AngleBrush(170f, 0f to Color(0x702E6282), 0.55f to Color(0x8F0C2E46), 1f to Color(0xA3082438)),
    edge = Color(0x40FFFFFF),
    shine = ShineBrush(x = 0.18f, width = 1.5f, height = 0.8f, color = Color(0x33FFFFFF), end = 0.58f),
    elevation = 6.dp
)
private val DaySheet = Surface(
    tint = AngleBrush(170f, 0f to Color(0xB51C4358), 0.55f to Color(0xBF0A2A40), 1f to Color(0xC7072233)),
    edge = Color(0x47FFFFFF),
    shine = ShineBrush(x = 0.18f, width = 1.5f, height = 0.5f, color = Color(0x24FFFFFF), end = 0.58f),
    elevation = 12.dp
)
private val DayOrbit = Surface(
    tint = AngleBrush(161f, 0f to Color(0x9E42657D), 1f to Color(0xC9122E46)),
    edge = Color(0x55FFFFFF),
    elevation = 6.dp
)
private val DaySlate = Surface(SolidColor(Color(0xC7222C3E)), edge = Color(0x24FFFFFF), elevation = 4.dp)
private val DayFoot = Surface(SolidColor(Color(0x80141C2A)), edge = Color.Transparent)
private val DayMist = Surface(SolidColor(Color(0xBA42526B)), edge = Color(0x24FFFFFF), elevation = 4.dp)

private val NightTint = AngleBrush(150f, 0f to Color(0xBA49374B), 0.45f to Color(0xCC1A192E), 1f to Color(0xDC100F22))
private val NightRim = Color(0x70FFCAA1)
private val NightShadow = Color(0x99040516)

private val NightSurface = Surface(NightTint, edge = NightRim, elevation = 6.dp, shadow = NightShadow)
private val NightFoot = Surface(NightTint, edge = Color.Transparent)
private val NightGlass = Surface(
    tint = NightTint,
    edge = NightRim,
    shine = ShineBrush(x = 0.12f, width = 1.2f, height = 0.85f, color = Color(0x28FFC699), end = 0.64f),
    elevation = 6.dp,
    shadow = NightShadow
)
private val NightOrbit = Surface(
    tint = AngleBrush(155f, 0f to Color(0x9E39435A), 1f to Color(0xDD09142B)),
    edge = Color(0x61FFD69B),
    elevation = 6.dp,
    shadow = NightShadow
)
private val NightCapsule = Surface(
    tint = AngleBrush(145f, 0f to Color(0xA6A46F68), 0.36f to Color(0xC9312237), 0.78f to Color(0xDE17162C), 1f to Color(0xC9483043)),
    edge = Color(0xB0FFD3B6),
    elevation = 10.dp,
    shadow = NightShadow,
    rim = Color(0x68FFE1C6)
)
private val NightSheet = Surface(
    tint = AngleBrush(150f, 0f to Color(0xF733293D), 1f to Color(0xFA111125)),
    edge = NightRim,
    elevation = 12.dp,
    shadow = NightShadow
)

@Composable
fun WaterBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val resources = LocalContext.current.resources
    val night = Water.Dark
    val top = WindowInsets.statusBars.getTop(LocalDensity.current).toFloat()
    val sharp = remember(resources, night) {
        ImageBitmap.imageResource(resources, if (night) R.drawable.bg_lake_night else R.drawable.bg_lake)
    }
    val blurred = remember(resources, night) {
        ImageBitmap.imageResource(resources, if (night) R.drawable.bg_lake_night_blur else R.drawable.bg_lake_blur)
    }
    val area = remember { mutableStateOf(IntSize.Zero) }
    val lake = remember(night, sharp, blurred, top) { Lake(night, sharp, blurred, top) { area.value } }
    CompositionLocalProvider(LocalLake provides lake) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .onSizeChanged { area.value = it }
                .drawBehind {
                    with(lake) { paint(sharp, this@drawBehind.size) }
                    if (!night) drawRect(DayVeil)
                },
            content = content
        )
    }
}

fun Modifier.frost(shape: Shape): Modifier = lakeSurface(shape, DayFrost, NightSurface)

fun Modifier.capsule(shape: Shape): Modifier = lakeSurface(shape, DayFrost, NightCapsule)

fun Modifier.glass(shape: Shape): Modifier = lakeSurface(shape, DayGlass, NightGlass)

fun Modifier.glassSheet(shape: Shape): Modifier = lakeSurface(shape, DaySheet, NightSheet)

fun Modifier.orbitGlass(shape: Shape): Modifier = lakeSurface(shape, DayOrbit, NightOrbit)

fun Modifier.slate(shape: Shape): Modifier = lakeSurface(shape, DaySlate, NightSurface)

fun Modifier.foot(shape: Shape): Modifier = lakeSurface(shape, DayFoot, NightFoot)

fun Modifier.mist(shape: Shape): Modifier = lakeSurface(shape, DayMist, NightSurface)

private fun Modifier.lakeSurface(shape: Shape, day: Surface, night: Surface): Modifier = composed {
    val lake = LocalLake.current
    val surface = if (Water.Dark) night else day
    var position by remember { mutableStateOf(Offset.Zero) }
    this
        .onGloballyPositioned { position = it.positionInRoot() }
        .shadow(surface.elevation, shape, clip = false, ambientColor = surface.shadow, spotColor = surface.shadow)
        .clip(shape)
        .drawBehind {
            if (lake != null) {
                translate(-position.x, -position.y) {
                    with(lake) { paint(blurred, lake.area().toSize()) }
                }
            }
            drawRect(surface.tint)
            surface.shine?.let { drawRect(it) }
        }
        .then(
            if (surface.rim == Color.Transparent) Modifier else Modifier.innerGlow(shape, surface.rim, x = 1.dp, y = 2.dp, blur = 4.dp)
        )
        .border(1.dp, surface.edge, shape)
}
