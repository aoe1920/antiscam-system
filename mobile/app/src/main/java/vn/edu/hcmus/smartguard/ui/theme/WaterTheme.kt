package vn.edu.hcmus.smartguard.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import vn.edu.hcmus.smartguard.R

object Water {
    val Ink = Color.White
    val Ink2 = Color(0xE6EEF8FF)
    val Accent = Color(0xFF8EEAFF)
    val AccentInk = Color(0xFF05283B)
    val Sky = Color(0xFF7B8FA9)
    val Sheet = Color(0xFF12324A)
    val Safe = Color(0xFF7EE0B0)
    val Danger = Color(0xFFFF9C9C)
}

private val Jakarta = FontFamily(
    Font(R.font.plus_jakarta_sans_regular, FontWeight.Normal),
    Font(R.font.plus_jakarta_sans_medium, FontWeight.Medium),
    Font(R.font.plus_jakarta_sans_semibold, FontWeight.SemiBold)
)

val Fraunces = FontFamily(
    Font(R.font.fraunces_light, FontWeight.Light),
    Font(R.font.fraunces_regular, FontWeight.Normal)
)

private val WaterColors = darkColorScheme(
    primary = Water.Accent,
    onPrimary = Water.AccentInk,
    secondary = Water.Accent,
    onSecondary = Water.AccentInk,
    background = Water.Sky,
    onBackground = Water.Ink,
    surface = Water.Sheet,
    onSurface = Water.Ink,
    surfaceVariant = Water.Sheet,
    onSurfaceVariant = Water.Ink2,
    surfaceContainerHigh = Water.Sheet,
    outline = Color(0x8CFFFFFF),
    error = Water.Danger
)

private fun sans(size: Int, line: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = Jakarta, fontSize = size.sp, lineHeight = line.sp, fontWeight = weight)

private fun display(size: Int, line: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = Fraunces, fontSize = size.sp, lineHeight = line.sp, fontWeight = weight)

private val WaterTypography = Typography(
    displayMedium = display(44, 50, FontWeight.Light),
    headlineMedium = display(28, 36),
    headlineSmall = display(24, 32),
    titleLarge = display(20, 28),
    titleMedium = sans(16, 24, FontWeight.SemiBold),
    titleSmall = sans(14, 20, FontWeight.SemiBold),
    bodyLarge = sans(16, 24),
    bodyMedium = sans(15, 22),
    bodySmall = sans(14, 20),
    labelLarge = sans(15, 20, FontWeight.SemiBold),
    labelMedium = sans(13, 18, FontWeight.Medium),
    labelSmall = sans(12, 16, FontWeight.Medium)
)

@Composable
fun SmartGuardTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = WaterColors, typography = WaterTypography, content = content)
}
