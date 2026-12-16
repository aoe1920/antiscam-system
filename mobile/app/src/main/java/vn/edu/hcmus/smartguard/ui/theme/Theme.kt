package vn.edu.hcmus.smartguard.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val AlertRed = Color(0xFFB91C1C)
val OkGreen = Color(0xFF15803D)

private val LightColors = lightColorScheme(
    primary = Color(0xFF1D4ED8),
    error = AlertRed
)

@Composable
fun SmartGuardTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = LightColors, content = content)
}
