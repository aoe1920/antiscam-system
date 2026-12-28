package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.OrbColors
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.capsule

private val CapsuleShape = RoundedCornerShape(76.dp)

@Composable
fun Note(text: String) = Text(text, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)

@Composable
fun Capsule(content: @Composable RowScope.() -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .capsule(CapsuleShape)
            .padding(start = 11.dp, top = 11.dp, bottom = 11.dp, end = 17.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content
    )
}

@Composable
fun DangerNote(text: String, lead: String? = null, icon: ImageVector = WaterIcons.Stop, onDismiss: (() -> Unit)? = null) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(Water.AlarmVeil)
            .padding(start = 18.dp, end = if (onDismiss == null) 18.dp else 4.dp, top = 12.dp, bottom = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
        Text(
            buildAnnotatedString {
                if (lead != null) {
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(lead) }
                    append(" ")
                }
                append(text)
            },
            style = MaterialTheme.typography.bodyMedium,
            color = Color.White,
            modifier = Modifier.weight(1f)
        )
        if (onDismiss != null) {
            IconButton(onClick = onDismiss) {
                Icon(WaterIcons.Close, contentDescription = "Đóng cảnh báo", tint = Color.White, modifier = Modifier.size(20.dp))
            }
        }
    }
}

@Composable
fun LevelDot(tone: RiskTone, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(10.dp)
            .drawBehind { drawCircle(Color(0xB3FFFFFF), radius = size.minDimension / 2 + 2.dp.toPx()) }
            .background(tone.orb().low, CircleShape)
    )
}

fun RiskTone.orb(): OrbColors = when (this) {
    RiskTone.SAFE -> OrbColors(Color(0xFF3CC08A), Color(0xFF1D8A5E), Color(0xFF0C4F35))
    RiskTone.UNKNOWN -> OrbColors(Color(0xFF647C9C), Color(0xFF3B506E), Color(0xFF1E2D42))
    RiskTone.CAUTION -> OrbColors(Color(0xFFE8B23A), Color(0xFFB07A0C), Color(0xFF6A4705))
    RiskTone.HIGH_RISK -> OrbColors(Color(0xFFEC8A55), Color(0xFFB4521F), Color(0xFF6B2C0C))
    RiskTone.CRITICAL -> OrbColors(Color(0xFFE0565C), Color(0xFFA3202B), Color(0xFF5E0E17))
}

fun RiskTone.glow(): Color = when (this) {
    RiskTone.SAFE -> Color(0x995FD3A0)
    RiskTone.UNKNOWN -> Color(0x7382AFDC)
    RiskTone.CAUTION -> Color(0x99F2C14E)
    RiskTone.HIGH_RISK -> Color(0xA6F39A6B)
    RiskTone.CRITICAL -> Color(0xA6FF6E6E)
}

fun RiskTone.bar(): Color = when (this) {
    RiskTone.SAFE -> Color(0xFF7EE0B0)
    RiskTone.UNKNOWN -> Color(0xFF9EC5E8)
    RiskTone.CAUTION -> Color(0xFFFFD166)
    RiskTone.HIGH_RISK -> Color(0xFFFFA774)
    RiskTone.CRITICAL -> Color(0xFFFF7B7B)
}
