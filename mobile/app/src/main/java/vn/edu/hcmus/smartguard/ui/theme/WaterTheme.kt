package vn.edu.hcmus.smartguard.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import vn.edu.hcmus.smartguard.R

object Water {
    val Ink = Color(0xFF1D2536)
    val Ink2 = Color(0xFF3F4D66)
    val Link = Color(0xFF2E4A86)
    val Danger = Color(0xFFA3202B)
    val Hairline = Color(0x1F1D2536)
    val OnDark = Color(0xFFF2F6FF)
    val OnDark2 = Color(0xFFE6EDF8)
    val Navy = Color(0xFF101D42)
    val Sheet = Color(0xFFF1F4FA)
}

private val Jakarta = FontFamily(
    Font(R.font.plus_jakarta_sans_regular, FontWeight.Normal),
    Font(R.font.plus_jakarta_sans_medium, FontWeight.Medium),
    Font(R.font.plus_jakarta_sans_semibold, FontWeight.SemiBold)
)

private val Fraunces = FontFamily(Font(R.font.fraunces_regular, FontWeight.Normal))

private val WaterColors = lightColorScheme(
    primary = Water.Link,
    onPrimary = Water.OnDark,
    secondary = Water.Link,
    onSecondary = Water.OnDark,
    background = Water.Sheet,
    onBackground = Water.Ink,
    surface = Water.Sheet,
    onSurface = Water.Ink,
    surfaceVariant = Water.Sheet,
    onSurfaceVariant = Water.Ink2,
    surfaceContainerHigh = Water.Sheet,
    surfaceTint = Water.Sheet,
    outline = Water.Ink2,
    error = Water.Danger
)

private fun sans(size: Int, line: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = Jakarta, fontSize = size.sp, lineHeight = line.sp, fontWeight = weight)

val WordmarkStyle = TextStyle(fontFamily = Fraunces, fontSize = 20.sp, lineHeight = 28.sp)

val OrbDigitsStyle = sans(30, 34).copy(fontFeatureSettings = "tnum")

private val Title = sans(17, 23, FontWeight.SemiBold)
private val Body = sans(15, 22)
private val Small = sans(13, 18)

private val WaterTypography = Typography(
    headlineSmall = Title,
    titleLarge = Title,
    titleMedium = Title,
    titleSmall = Body.copy(fontWeight = FontWeight.SemiBold),
    bodyLarge = Body,
    bodyMedium = Body,
    bodySmall = Small,
    labelLarge = Body.copy(fontWeight = FontWeight.SemiBold),
    labelMedium = Small.copy(fontWeight = FontWeight.SemiBold),
    labelSmall = Small
)

@Composable
fun SmartGuardTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = WaterColors, typography = WaterTypography, content = content)
}
