package vn.edu.hcmus.smartguard.ui.notify

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.ServerTime
import vn.edu.hcmus.smartguard.ui.area.AreaController
import vn.edu.hcmus.smartguard.ui.area.AreaLoad
import vn.edu.hcmus.smartguard.ui.family.AlertLoad
import vn.edu.hcmus.smartguard.ui.family.FamilyController
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.home.bar
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterLink
import vn.edu.hcmus.smartguard.ui.water.WaterPanel
import vn.edu.hcmus.smartguard.ui.water.WaterToggle

private const val FAMILY_SHOWN = 5
private val PushShape = RoundedCornerShape(18.dp)

@Composable
fun NotifyPanel(
    family: FamilyController,
    area: AreaController,
    alertsOn: Boolean,
    onAlertSettings: () -> Unit,
    onSignIn: () -> Unit,
    onOpenFamily: () -> Unit,
    onClose: () -> Unit
) {
    DisposableEffect(family) {
        family.openAlerts()
        onDispose { family.closeAlerts() }
    }
    LaunchedEffect(area) { area.loadIfNeeded() }

    WaterPanel(label = "Thông báo", onClose = onClose) {
        Text(
            "Thông báo",
            style = MaterialTheme.typography.titleMedium,
            color = Water.Ink,
            modifier = Modifier.semantics { heading() }
        )
        PushRow(alertsOn, onAlertSettings)
        Section("Người thân") {
            if (family.phone == null) {
                Note("Đăng nhập để nhận cảnh báo khi người thân gặp đối tượng nguy hiểm.")
                WaterLink("Đăng nhập", onClick = onSignIn)
            } else {
                FamilyAlerts(family)
                WaterLink("Mở tab Gia đình", onClick = onOpenFamily)
            }
        }
        Section("Quanh bạn (3 km)") { AreaAlerts(area) }
    }
}

@Composable
private fun PushRow(on: Boolean, onChange: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(PushShape)
            .background(Water.Now.row)
            .border(1.dp, Water.Now.rowEdge, PushShape)
            .toggleable(value = on, role = Role.Switch, onValueChange = { onChange() })
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Nhận cảnh báo trên máy này", style = MaterialTheme.typography.titleSmall, color = Water.Ink, modifier = Modifier.weight(1f))
            WaterToggle(on)
        }
        Text("Hiện cả khi bạn không mở SmartGuard", style = TinyStyle, color = Water.Ink2)
    }
}

@Composable
private fun Section(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        HorizontalDivider(color = Water.Hairline, modifier = Modifier.padding(bottom = 4.dp))
        Text(title, style = MaterialTheme.typography.labelMedium, color = Water.Ink2, modifier = Modifier.semantics { heading() })
        content()
    }
}

@Composable
private fun FamilyAlerts(family: FamilyController) {
    when (val load = family.alerts) {
        AlertLoad.Loading -> Note("Đang tải…")
        AlertLoad.Failed -> {
            Note("Chưa tải được cảnh báo của người thân.")
            WaterLink("Thử lại", onClick = family::refreshAlerts)
        }
        is AlertLoad.Ready -> {
            if (load.alerts.isEmpty()) Note("Chưa có cảnh báo nào từ người thân.")
            load.alerts.take(FAMILY_SHOWN).forEach { alert ->
                AlertLine(Color(0xFFFF5A66), alert.at?.let { ServerTime.short(it) }) {
                    withStyle(Strong) { append(alert.who) }
                    append(" gặp đối tượng nguy hiểm ")
                    withStyle(Strong) { append(alert.entityText) }
                    alert.score?.let { append(" · điểm ${RiskDisplay.formatScore(it)}/100") }
                }
            }
        }
    }
}

@Composable
private fun AreaAlerts(area: AreaController) {
    when (val load = area.load) {
        AreaLoad.Loading -> Note("Đang tải…")
        is AreaLoad.Failed -> {
            Note("Chưa tải được cảnh báo.")
            WaterLink("Thử lại", onClick = area::refresh)
        }
        is AreaLoad.Ready -> {
            if (load.alerts.isEmpty()) Note("Chưa có cảnh báo nào quanh khu vực.")
            load.alerts.forEach { alert -> AlertLine(alert.tone.bar(), alert.distanceText) { append(alert.title) } }
        }
    }
}

@Composable
private fun AlertLine(dot: Color, aside: String?, text: AnnotatedString.Builder.() -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().semantics(mergeDescendants = true) { },
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Box(Modifier.padding(top = 6.dp).size(8.dp).clip(CircleShape).background(dot))
        Text(buildAnnotatedString(text), style = MaterialTheme.typography.labelSmall, color = Water.Ink, modifier = Modifier.weight(1f))
        if (!aside.isNullOrEmpty()) Text(aside, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
    }
}

private val Strong = SpanStyle(fontWeight = FontWeight.SemiBold)
