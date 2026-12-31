package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.HISTORY_MAX
import vn.edu.hcmus.smartguard.data.remote.LookupOutcome
import vn.edu.hcmus.smartguard.domain.HistoryDays
import vn.edu.hcmus.smartguard.domain.HistoryEntry
import vn.edu.hcmus.smartguard.domain.LookupMode
import vn.edu.hcmus.smartguard.domain.ReportTarget
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.ui.lookup.PostImageRow
import vn.edu.hcmus.smartguard.ui.theme.CapsuleSubStyle
import vn.edu.hcmus.smartguard.ui.theme.CapsuleTitleStyle
import vn.edu.hcmus.smartguard.ui.theme.PhoneMetaStyle
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.ScoreOrb
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterLink
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented

data class PermissionActions(
    val callScreening: () -> Unit,
    val hangUp: () -> Unit,
    val notificationListener: () -> Unit,
    val overlay: () -> Unit,
    val notifications: () -> Unit,
    val locationAndContacts: () -> Unit,
    val allRuntime: () -> Unit,
    val autostart: () -> Unit = {},
    val battery: () -> Unit = {}
)

@Composable
fun LookupTab(
    controller: HomeController,
    sosEnabled: Boolean,
    onLookup: () -> Unit,
    onScanQr: () -> Unit,
    onProtection: () -> Unit,
    onSos: () -> Unit,
    onDetail: () -> Unit,
    onOpenSaved: (HistoryEntry) -> Unit,
    onReport: (ReportTarget) -> Unit,
    onSignIn: () -> Unit,
    historyJump: Int
) {
    val clipboard = LocalClipboardManager.current
    val mode = controller.mode
    WaterSegmented(
        options = LookupMode.entries.map { it.label },
        selected = mode.ordinal,
        onSelect = { controller.selectMode(LookupMode.entries[it]) }
    )
    FrostCard(title = null) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(mode.hint, style = MaterialTheme.typography.labelMedium, color = Water.Ink, modifier = Modifier.weight(1f))
            WaterButton(
                "Dán",
                onClick = { clipboard.getText()?.text?.takeIf { it.isNotBlank() }?.let(controller::edit) },
                kind = WaterButtonKind.Soft,
                compact = true,
                leading = WaterIcons.Paste
            )
        }
        WaterField(
            value = controller.query,
            onValueChange = controller::edit,
            label = mode.hint,
            placeholder = mode.example,
            minLines = if (mode == LookupMode.TEXT) 5 else 1,
            maxLines = if (mode == LookupMode.TEXT) 8 else 1,
            isError = controller.inputError != null,
            keyboardOptions = keyboardFor(mode)
        )
        if (mode == LookupMode.TEXT) {
            PostImageRow(
                image = controller.postImage,
                enabled = !controller.loading,
                onPicked = controller::attachImage,
                onRemove = controller::removeImage,
                onError = controller::rejectImage
            )
        }
        controller.inputError?.let {
            Text(
                it,
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (mode == LookupMode.TEXT) {
                val protection by controller.protection.collectAsState()
                Box(modifier = Modifier.weight(1f)) {
                    WaterLink(
                        "Mức cảnh báo: ${protection.label}",
                        onClick = onProtection,
                        enabled = !controller.loading,
                        small = true,
                        modifier = Modifier.heightIn(min = 48.dp).wrapContentHeight(Alignment.CenterVertically)
                    )
                }
            } else if (mode == LookupMode.QR) {
                WaterButton(
                    "Quét mã",
                    onClick = onScanQr,
                    kind = WaterButtonKind.Soft,
                    enabled = !controller.loading,
                    leading = WaterIcons.Qr,
                    modifier = Modifier.weight(1f)
                )
            } else {
                Spacer(Modifier.weight(1f))
            }
            WaterButton(
                if (controller.loading) "Đang kiểm tra…" else "Kiểm tra",
                onClick = onLookup,
                enabled = !controller.loading,
                trailing = if (controller.loading) null else WaterIcons.Forward
            )
        }
        controller.result?.let { shown ->
            val message = if (shown.risk == RiskDisplay.UNVERIFIED) shown.reason else shown.notice
            message?.let { Note(it) }
        }
    }
    controller.result?.let { ResultView(it, sosEnabled, onSos, onDetail, onReport) }
    HistoryCard(controller, onSignIn, onOpenSaved, historyJump)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ResultView(
    result: LookupOutcome,
    sosEnabled: Boolean,
    onSos: () -> Unit,
    onDetail: () -> Unit,
    onReport: (ReportTarget) -> Unit
) {
    val risk = result.risk
    val danger = result.dangerous || risk.tone == RiskTone.CRITICAL || risk.tone == RiskTone.HIGH_RISK
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (danger) DangerNote("Không chuyển tiền, không gửi mã OTP cho đến khi xác minh được người này.", lead = "Dừng lại.")
        Capsule {
            ScoreOrb(
                value = risk.score,
                caption = risk.caption,
                colors = risk.tone.orb(),
                glow = risk.tone.glow(),
                description = "Điểm tín nhiệm ${risk.score}, ${risk.caption}, mức ${risk.label}",
                onClick = onDetail
            )
            Column(modifier = Modifier.weight(1f)) {
                Text("Kết quả kiểm tra", style = CapsuleSubStyle, color = Water.Ink2)
                Text(
                    result.subject,
                    style = CapsuleTitleStyle,
                    color = Water.Ink,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 2.dp).semantics { heading() }
                )
                result.detail.phoneMeta?.takeIf { result.facts.isEmpty() }?.let {
                    Text("${it.kind} · ${it.origin}", style = PhoneMetaStyle, color = Water.Ink2, modifier = Modifier.padding(top = 4.dp))
                }
                Row(
                    modifier = Modifier.padding(top = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    LevelDot(risk.tone)
                    Text("${risk.label} · ${risk.range}", style = MaterialTheme.typography.titleSmall, color = Water.Ink2)
                }
                if (result.tactics.isNotEmpty()) TacticChips(result.tactics)
                FlowRow(
                    modifier = Modifier.padding(top = 12.dp, bottom = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(18.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    WaterLink("Xem chi tiết", onClick = onDetail)
                    result.reportTarget?.takeIf { risk.tone != RiskTone.SAFE }?.let { target ->
                        WaterLink(
                            if (target.type == EntityVerifier.TYPE_BANK) "Tố cáo tài khoản này" else "Tố cáo số này",
                            onClick = { onReport(target) }
                        )
                    }
                }
            }
        }
        if (danger) {
            SosButton("Gửi SOS cho người thân", enabled = sosEnabled, onSos = onSos)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TacticChips(tactics: List<String>) {
    FlowRow(
        modifier = Modifier.padding(top = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        tactics.forEach {
            Text(
                it,
                style = TinyStyle,
                color = Color(0xFF6A4705),
                modifier = Modifier
                    .clip(CircleShape)
                    .background(Color(0xE6FFE2A0))
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            )
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun HistoryCard(controller: HomeController, onSignIn: () -> Unit, onOpen: (HistoryEntry) -> Unit, jump: Int) {
    val place = remember { BringIntoViewRequester() }
    LaunchedEffect(jump, controller.history) { if (jump > 0) place.bringIntoView() }
    FrostCard("Lịch sử kiểm tra", gap = 10.dp, modifier = Modifier.bringIntoViewRequester(place)) {
        when (val state = controller.history) {
            HistoryState.NeedSignIn -> {
                Note("Đăng nhập để xem lịch sử của riêng bạn, dùng chung trên web và app.")
                WaterLink("Đăng nhập", onClick = onSignIn)
            }
            HistoryState.Loading -> Note("Đang tải…")
            HistoryState.Failed -> {
                Note("Chưa tải được lịch sử. Kiểm tra mạng rồi thử lại.")
                WaterLink("Thử lại", onClick = controller::retryHistory)
            }
            is HistoryState.Ready -> HistoryList(state.entries, onOpen)
        }
    }
}

@Composable
private fun HistoryList(entries: List<HistoryEntry>, onOpen: (HistoryEntry) -> Unit) {
    if (entries.isEmpty()) {
        Note("Chưa có lượt kiểm tra nào.")
        return
    }
    var search by rememberSaveable { mutableStateOf("") }
    var limit by rememberSaveable { mutableIntStateOf(HistoryDays.FIRST_PAGE) }
    WaterField(
        value = search,
        onValueChange = { search = it },
        label = "Tìm trong lịch sử kiểm tra",
        placeholder = "Tìm số, nội dung, mức rủi ro…",
        leading = WaterIcons.Search,
        pill = true
    )
    val query = search.trim()
    val shown = if (query.isEmpty()) entries.take(limit) else entries.filter { it.matches(query) }
    if (query.isNotEmpty()) {
        Text(
            if (shown.isEmpty()) "Không có lượt nào khớp “$query”." else "Tìm thấy ${shown.size} lượt khớp “$query”",
            style = MaterialTheme.typography.labelSmall,
            color = Water.Ink2,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
        )
    }
    for (day in HistoryDays.group(shown, LocalDate.now())) {
        Column {
            Text(
                day.label,
                style = MaterialTheme.typography.titleSmall,
                color = Water.Ink2,
                modifier = Modifier.padding(top = 6.dp).semantics { heading() }
            )
            day.entries.forEachIndexed { index, entry ->
                if (index > 0) HorizontalDivider(color = Water.Hairline)
                HistoryRow(entry, onOpen = { onOpen(entry) })
            }
        }
    }
    if (query.isEmpty() && shown.size < entries.size) {
        WaterLink("Xem thêm", onClick = { limit += HistoryDays.NEXT_PAGE })
    } else if (entries.size >= HISTORY_MAX) {
        Note("Lịch sử giữ $HISTORY_MAX lượt kiểm tra gần nhất.")
    }
}

@Composable
private fun HistoryRow(entry: HistoryEntry, onOpen: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClickLabel = "Xem lại kết quả", onClick = onOpen)
            .semantics(mergeDescendants = true) { stateDescription = entry.risk.label }
            .heightIn(min = 48.dp)
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        LevelDot(entry.risk.tone)
        Text(entry.type, style = TinyStyle, fontWeight = FontWeight.SemiBold, color = Water.Ink2, modifier = Modifier.width(56.dp))
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                entry.value,
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Ink,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            entry.clock?.let { Text(it, style = MaterialTheme.typography.labelSmall, color = Water.Ink2) }
        }
        Text(entry.score, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
    }
}

internal fun keyboardFor(mode: LookupMode): KeyboardOptions = when (mode) {
    LookupMode.PHONE -> KeyboardOptions(keyboardType = KeyboardType.Phone)
    LookupMode.BANK -> KeyboardOptions(keyboardType = KeyboardType.Number)
    LookupMode.TEXT, LookupMode.QR -> KeyboardOptions.Default
}
