package vn.edu.hcmus.smartguard.ui.theme

import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.sp
import vn.edu.hcmus.smartguard.R

private val LocalWaterPalette = staticCompositionLocalOf { DayPalette }

object Water {
    val Alarm = Color(0xFFA3202B)
    val AlarmVeil = Color(0xDBA3202B)
    val Badge = Color(0xFFD23744)

    val Now: WaterPalette
        @Composable @ReadOnlyComposable get() = LocalWaterPalette.current
    val Dark: Boolean
        @Composable @ReadOnlyComposable get() = Now.dark
    val Ink: Color
        @Composable @ReadOnlyComposable get() = Now.ink
    val Ink2: Color
        @Composable @ReadOnlyComposable get() = Now.ink2
    val Link: Color
        @Composable @ReadOnlyComposable get() = Now.link
    val Danger: Color
        @Composable @ReadOnlyComposable get() = Now.danger
    val Good: Color
        @Composable @ReadOnlyComposable get() = Now.good
    val Warn: Color
        @Composable @ReadOnlyComposable get() = Now.warn
    val Hairline: Color
        @Composable @ReadOnlyComposable get() = Now.hairline
    val OnDark: Color
        @Composable @ReadOnlyComposable get() = Now.onDark
    val OnDark2: Color
        @Composable @ReadOnlyComposable get() = Now.onDark2
    val Sheet: Color
        @Composable @ReadOnlyComposable get() = Now.sheet
}

private val Jakarta = FontFamily(
    Font(R.font.plus_jakarta_sans_light, FontWeight.Light),
    Font(R.font.plus_jakarta_sans_regular, FontWeight.Normal),
    Font(R.font.plus_jakarta_sans_medium, FontWeight.Medium),
    Font(R.font.plus_jakarta_sans_semibold, FontWeight.SemiBold),
    Font(R.font.plus_jakarta_sans_bold, FontWeight.Bold)
)

private val Fraunces = FontFamily(Font(R.font.fraunces_regular, FontWeight.Normal))

private val DayColors = lightColorScheme(
    primary = DayPalette.link,
    onPrimary = DayPalette.primaryInk,
    secondary = DayPalette.link,
    onSecondary = DayPalette.primaryInk,
    background = DayPalette.sheet,
    onBackground = DayPalette.ink,
    surface = DayPalette.sheet,
    onSurface = DayPalette.ink,
    surfaceVariant = DayPalette.sheet,
    onSurfaceVariant = DayPalette.ink2,
    surfaceContainerHigh = DayPalette.sheet,
    surfaceTint = DayPalette.sheet,
    outline = DayPalette.ink2,
    error = DayPalette.danger
)

private val NightColors = darkColorScheme(
    primary = NightPalette.link,
    onPrimary = NightPalette.primaryInk,
    secondary = NightPalette.link,
    onSecondary = NightPalette.primaryInk,
    background = NightPalette.sheet,
    onBackground = NightPalette.ink,
    surface = NightPalette.sheet,
    onSurface = NightPalette.ink,
    surfaceVariant = NightPalette.sheet,
    onSurfaceVariant = NightPalette.ink2,
    surfaceContainerHigh = NightPalette.sheet,
    surfaceTint = NightPalette.sheet,
    outline = NightPalette.ink2,
    error = NightPalette.danger
)

private val WholeLine = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)

private fun sans(size: Double, line: Double = size * 1.5, weight: FontWeight = FontWeight.Normal) = TextStyle(
    fontFamily = Jakarta,
    fontSize = size.sp,
    lineHeight = line.sp,
    lineHeightStyle = WholeLine,
    platformStyle = PlatformTextStyle(includeFontPadding = false),
    fontWeight = weight
)

val WordmarkStyle = TextStyle(fontFamily = Fraunces, fontSize = 17.sp, lineHeight = 24.sp)

val OrbDigitsStyle = sans(30.0, 30.0, FontWeight.Light).copy(fontFeatureSettings = "tnum")

val CircleDigitsStyle = sans(24.0, 24.0, FontWeight.Light).copy(fontFeatureSettings = "tnum")

val OrbCaptionStyle = sans(9.5, 12.5)

val CapsuleSubStyle = sans(10.5)

val CapsuleTitleStyle = sans(15.5, 18.6, FontWeight.Medium).copy(lineBreak = LineBreak.Heading)

val PanelTitleStyle = sans(16.0, weight = FontWeight.SemiBold)

val AlertLineStyle = sans(13.0, 18.85)

val TinyStyle = sans(12.0)

val FieldStyle = sans(16.0)

val TabLabelStyle = sans(11.0, 14.0, FontWeight.Medium)

val CardHeadingStyle = sans(19.0, weight = FontWeight.SemiBold)

val SheetTitleStyle = sans(24.0, 30.0, FontWeight.SemiBold).copy(letterSpacing = (-0.6).sp)

val DetailStyle = sans(14.0, 20.0)

val PhoneMetaStyle = sans(12.5, weight = FontWeight.Medium)

private val Title = sans(15.0, weight = FontWeight.SemiBold)
private val Body = sans(14.0)
private val Small = sans(13.0)

private val WaterTypography = Typography(
    headlineSmall = Title,
    titleLarge = Title,
    titleMedium = Title,
    titleSmall = Body.copy(fontWeight = FontWeight.SemiBold),
    bodyLarge = Body,
    bodyMedium = Body,
    bodySmall = Small,
    labelLarge = Title,
    labelMedium = Small.copy(fontWeight = FontWeight.SemiBold),
    labelSmall = Small
)

private val LargeTitle = sans(19.0, weight = FontWeight.SemiBold)
private val LargeBody = sans(18.0, 26.0)
private val LargeSmall = sans(16.0, 23.0)

private val LargeWaterTypography = Typography(
    headlineSmall = LargeTitle,
    titleLarge = LargeTitle,
    titleMedium = LargeTitle,
    titleSmall = LargeBody.copy(fontWeight = FontWeight.SemiBold),
    bodyLarge = LargeBody,
    bodyMedium = LargeBody,
    bodySmall = LargeSmall,
    labelLarge = LargeTitle,
    labelMedium = LargeSmall.copy(fontWeight = FontWeight.SemiBold),
    labelSmall = LargeSmall
)

@Composable
fun SmartGuardTheme(dark: Boolean = false, largeText: Boolean = false, content: @Composable () -> Unit) {
    val palette = if (dark) NightPalette else DayPalette
    val typography = if (largeText) LargeWaterTypography else WaterTypography
    MaterialTheme(colorScheme = if (dark) NightColors else DayColors, typography = typography) {
        CompositionLocalProvider(
            LocalWaterPalette provides palette,
            LocalContentColor provides palette.ink,
            content = content
        )
    }
}

@Composable
fun DeepWater(content: @Composable () -> Unit) {
    val palette = if (Water.Dark) NightPalette else DeepPalette
    CompositionLocalProvider(
        LocalWaterPalette provides palette,
        LocalContentColor provides palette.ink,
        content = content
    )
}
