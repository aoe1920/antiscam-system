package vn.edu.hcmus.smartguard.ui.home

import android.provider.Settings
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.LookupOutcome
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.HistoryEntry
import vn.edu.hcmus.smartguard.domain.LookupMode
import vn.edu.hcmus.smartguard.domain.ReportTarget
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.domain.ScamTips
import vn.edu.hcmus.smartguard.ui.lookup.PostImageRow
import vn.edu.hcmus.smartguard.ui.overview.TodayCard
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.NavyOrb
import vn.edu.hcmus.smartguard.ui.water.ScoreOrb
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented
import vn.edu.hcmus.smartguard.ui.water.mist
import vn.edu.hcmus.smartguard.ui.water.slate

private const val TIP_INTERVAL_MS = 6_000L

data class PermissionActions(
    val callScreening: () -> Unit,
    val notificationListener: () -> Unit,
    val overlay: () -> Unit,
    val runtime: () -> Unit,
    val runtimeLabel: String
)

@Composable
fun OverviewTab(
    permissions: PermissionState,
    actions: PermissionActions,
    controller: HomeController,
    today: DayStats,
    sosEnabled: Boolean,
    onSos: () -> Unit,
    onOpenMap: () -> Unit,
    onOpenToday: () -> Unit,
    onLookup: (LookupMode) -> Unit,
    onScanQr: () -> Unit
) {
    val runtimeGranted = permissions.notifications && permissions.location && permissions.contacts
    val checks = listOfNotNull(
        permissions.callScreening.takeIf { permissions.callScreeningSupported },
        permissions.notificationListener,
        permissions.overlay,
        runtimeGranted
    )

    controller.banner?.let { DangerNote(it, onDismiss = controller::dismissBanner) }
    TipsCapsule(ready = checks.count { it }, total = checks.size)

    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ProtectionCircle(
            label = if (permissions.callScreeningSupported) "Lọc cuộc gọi" else "Cần Android 10",
            icon = WaterIcons.Phone,
            on = permissions.callScreening,
            enabled = permissions.callScreeningSupported,
            onEnable = actions.callScreening
        )
        ProtectionCircle("Đọc tin nhắn", WaterIcons.Message, permissions.notificationListener, onEnable = actions.notificationListener)
        ProtectionCircle("Cảnh báo nổi", WaterIcons.Warning, permissions.overlay, onEnable = actions.overlay)
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        QuickPill("Tra SĐT", WaterIcons.Phone) { onLookup(LookupMode.PHONE) }
        QuickPill("Tra STK", WaterIcons.Card) { onLookup(LookupMode.BANK) }
        QuickPill("Quét QR", WaterIcons.Qr, onScanQr)
    }
    Row { QuickPill("Xem bản đồ cảnh báo 3 km", WaterIcons.Map, onOpenMap) }

    FrostCard("SOS khẩn cấp") {
        Text(
            if (controller.sosEntity.isBlank()) {
                "Báo ngay cho người thân đã xác nhận bảo hộ bạn."
            } else {
                "Báo ngay cho người thân đã xác nhận bảo hộ bạn, kèm nội dung đang tra cứu: ${controller.sosEntity}"
            },
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink2,
            maxLines = 4,
            overflow = TextOverflow.Ellipsis
        )
        WaterButton(
            "Gửi SOS",
            onClick = onSos,
            kind = WaterButtonKind.Danger,
            enabled = sosEnabled,
            minHeight = 56.dp,
            modifier = Modifier.fillMaxWidth()
        )
    }

    TodayCard(today, onOpenToday)

    FrostCard("Quyền bảo vệ nền") {
        Text(
            "SmartGuard đọc thông báo SMS, Zalo, Messenger, Telegram, Viber, WhatsApp, Gmail để tìm SĐT lạ, số tài khoản " +
                "và đường dẫn. App không gửi nội dung tin nhắn đi và bỏ qua số có trong danh bạ. Khi phát hiện nguy hiểm, " +
                "app tự gửi SOS cho người bảo hộ của bạn.",
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink2
        )
        Row(
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Thông báo, vị trí SOS, danh bạ", style = MaterialTheme.typography.titleSmall, color = Water.Ink)
                Text(if (runtimeGranted) "Đã bật" else "Chưa bật", style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
            }
            if (!runtimeGranted) WaterButton(actions.runtimeLabel, onClick = actions.runtime, kind = WaterButtonKind.Soft)
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TipsCapsule(ready: Int, total: Int) {
    val resolver = LocalContext.current.contentResolver
    val moving = remember { Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
    val pager = rememberPagerState { ScamTips.size }
    if (moving) {
        LaunchedEffect(pager.settledPage) {
            delay(TIP_INTERVAL_MS)
            if (!pager.isScrollInProgress) pager.animateScrollToPage((pager.settledPage + 1) % ScamTips.size)
        }
    }
    Capsule {
        ScoreOrb(
            value = "$ready/$total",
            caption = "lớp bảo vệ",
            colors = NavyOrb,
            description = "Đã bật $ready trên $total lớp bảo vệ"
        )
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            HorizontalPager(state = pager, beyondBoundsPageCount = ScamTips.size, pageSpacing = 12.dp) { page ->
                val item = ScamTips[page]
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(item.tag, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
                    Text(item.title, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
                    Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        Icon(
                            WaterIcons.Tip,
                            contentDescription = null,
                            tint = Water.Ink2,
                            modifier = Modifier.padding(top = 2.dp).size(13.dp)
                        )
                        Text(item.tip, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
                    }
                }
            }
            Row(
                modifier = Modifier.clearAndSetSemantics { },
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                repeat(ScamTips.size) { index ->
                    val active = index == pager.currentPage
                    Box(
                        Modifier
                            .size(width = if (active) 16.dp else 6.dp, height = 6.dp)
                            .clip(CircleShape)
                            .background(if (active) Water.Ink else Color(0x591D2536))
                    )
                }
            }
        }
    }
}

@Composable
private fun RowScope.ProtectionCircle(
    label: String,
    icon: ImageVector,
    on: Boolean,
    enabled: Boolean = true,
    onEnable: () -> Unit
) {
    Column(
        modifier = Modifier
            .weight(1f)
            .aspectRatio(1f)
            .mist(CircleShape)
            .clickable(enabled = enabled && !on, role = Role.Button, onClickLabel = "Bật", onClick = onEnable)
            .semantics(mergeDescendants = true) { stateDescription = if (on) "Đã bật" else "Chưa bật" }
            .padding(horizontal = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically)
    ) {
        Icon(icon, contentDescription = null, tint = Water.OnDark, modifier = Modifier.size(20.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = Water.OnDark, textAlign = TextAlign.Center, maxLines = 2)
        if (enabled) Toggle(on)
    }
}

@Composable
private fun Toggle(on: Boolean) {
    Box(
        modifier = Modifier
            .size(width = 40.dp, height = 22.dp)
            .clip(CircleShape)
            .background(if (on) Water.Navy else Color(0x33FFFFFF))
            .border(1.dp, Color(0x40FFFFFF), CircleShape)
            .padding(3.dp),
        contentAlignment = if (on) Alignment.CenterEnd else Alignment.CenterStart
    ) {
        Box(Modifier.size(16.dp).clip(CircleShape).background(if (on) Color.White else Color(0xB3FFFFFF)))
    }
}

@Composable
private fun RowScope.QuickPill(label: String, icon: ImageVector, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .weight(1f)
            .slate(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .heightIn(min = 48.dp)
            .padding(start = 6.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier.size(34.dp).clip(CircleShape).background(Color(0x8F141C2A)),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = Water.OnDark2, modifier = Modifier.size(15.dp))
        }
        Text(label, style = MaterialTheme.typography.labelSmall, color = Water.OnDark, modifier = Modifier.weight(1f))
    }
}

@Composable
fun LookupTab(
    controller: HomeController,
    sosEnabled: Boolean,
    onLookup: () -> Unit,
    onScanQr: () -> Unit,
    onSos: () -> Unit,
    onDetail: () -> Unit,
    onReport: (ReportTarget) -> Unit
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
                leading = WaterIcons.Paste
            )
        }
        WaterField(
            value = controller.query,
            onValueChange = controller::edit,
            label = mode.hint,
            placeholder = mode.example,
            minLines = if (mode == LookupMode.TEXT) 4 else 1,
            maxLines = if (mode == LookupMode.TEXT) 8 else 1,
            isError = controller.inputError != null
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
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (mode == LookupMode.QR) {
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
                if (controller.loading) "Đang kiểm tra" else "Kiểm tra",
                onClick = onLookup,
                enabled = !controller.loading,
                trailing = WaterIcons.Forward
            )
        }
    }
    controller.result?.let { ResultView(it, sosEnabled, onSos, onDetail, onReport) }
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
    val danger = result.alert != null || risk.tone == RiskTone.CRITICAL || risk.tone == RiskTone.HIGH_RISK
    if (danger) DangerNote("Dừng lại. Không chuyển tiền, không gửi mã OTP cho đến khi xác minh được người này.")
    Capsule {
        ScoreOrb(
            value = risk.score,
            caption = risk.caption,
            colors = risk.tone.orb(),
            description = "Điểm tín nhiệm ${risk.score}, ${risk.caption}"
        )
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Kết quả kiểm tra", style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
            Text(
                result.subject,
                style = MaterialTheme.typography.titleMedium,
                color = Water.Ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.semantics { heading() }
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LevelDot(risk.tone, Modifier.padding(top = 6.dp))
                Column(modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
                    Text(risk.label, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
                    Text(risk.range, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
                }
            }
        }
    }
    FrostCard("Vì sao có kết quả này") {
        Text(result.reason, style = MaterialTheme.typography.bodyMedium, color = Water.Ink)
        if (result.tactics.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                result.tactics.forEach {
                    Text(
                        it,
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF6A4705),
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(Color(0xE6FFE2A0))
                            .padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }
        }
        result.facts.forEach { (name, value) ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(name, style = MaterialTheme.typography.bodyMedium, color = Water.Ink2, modifier = Modifier.weight(0.42f))
                Text(value, style = MaterialTheme.typography.bodyMedium, color = Water.Ink, modifier = Modifier.weight(0.58f))
            }
        }
        result.notice?.let { Note(it) }
        if (danger) {
            WaterButton(
                "Gửi SOS cho người thân",
                onClick = onSos,
                kind = WaterButtonKind.Danger,
                enabled = sosEnabled,
                modifier = Modifier.fillMaxWidth()
            )
        }
        val hasDetail = !result.detail.isEmpty || result.graphKey != null
        if (hasDetail || result.reportTarget != null) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (hasDetail) WaterButton("Xem chi tiết", onClick = onDetail, kind = WaterButtonKind.Soft)
                result.reportTarget?.let { target ->
                    WaterButton(
                        if (target.type == EntityVerifier.TYPE_BANK) "Tố cáo tài khoản này" else "Tố cáo số này",
                        onClick = { onReport(target) },
                        kind = WaterButtonKind.Soft,
                        leading = WaterIcons.Flag
                    )
                }
            }
        }
    }
}

@Composable
fun HistoryTab(controller: HomeController, onOpenFamily: () -> Unit) {
    LaunchedEffect(Unit) { controller.loadHistory() }
    FrostCard("Lịch sử kiểm tra") {
        when (val state = controller.history) {
            HistoryState.NeedPhone -> {
                Note("Lưu SĐT của bạn ở tab Gia đình để xem lịch sử của riêng bạn.")
                WaterButton("Đến tab Gia đình", onClick = onOpenFamily, modifier = Modifier.fillMaxWidth())
            }
            HistoryState.Loading -> Note("Đang tải…")
            HistoryState.Failed -> {
                Note("Chưa tải được lịch sử.")
                WaterButton("Thử lại", onClick = controller::loadHistory, kind = WaterButtonKind.Soft, modifier = Modifier.fillMaxWidth())
            }
            is HistoryState.Ready -> HistoryList(state.entries)
        }
    }
}

@Composable
private fun HistoryList(entries: List<HistoryEntry>) {
    if (entries.isEmpty()) {
        Note("Chưa có lượt kiểm tra nào.")
        return
    }
    var search by rememberSaveable { mutableStateOf("") }
    WaterField(
        value = search,
        onValueChange = { search = it },
        label = "Tìm trong lịch sử kiểm tra",
        placeholder = "Tìm số, nội dung, mức rủi ro…",
        leading = WaterIcons.Search
    )
    val shown = entries.filter { it.matches(search) }
    if (shown.isEmpty()) Note("Không có lượt nào khớp “${search.trim()}”.")
    Column {
        shown.forEachIndexed { index, entry ->
            if (index > 0) HorizontalDivider(color = Water.Hairline)
            HistoryRow(entry)
        }
    }
}

@Composable
private fun HistoryRow(entry: HistoryEntry) {
    Row(
        modifier = Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }.padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        LevelDot(entry.risk.tone)
        Text(entry.type, style = MaterialTheme.typography.labelMedium, color = Water.Ink2, modifier = Modifier.widthIn(min = 58.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(entry.value, style = MaterialTheme.typography.bodyMedium, color = Water.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                listOfNotNull(entry.risk.label, entry.time).joinToString(" · "),
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2
            )
        }
        Text(entry.score, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
    }
}

@Composable
fun FamilyTab(controller: HomeController, onSave: () -> Unit, onInvite: () -> Unit, onConfirm: () -> Unit) {
    val enabled = !controller.loading
    FrostCard("SĐT của bạn") {
        WaterField(controller.userPhone, { controller.userPhone = it }, "SĐT của bạn", placeholder = "SĐT của bạn")
        WaterButton("Lưu SĐT của tôi", onSave, Modifier.fillMaxWidth(), enabled = enabled)
    }
    FrostCard("Nhờ người thân bảo hộ") {
        WaterField(controller.guardianPhone, { controller.guardianPhone = it }, "SĐT người thân", placeholder = "SĐT người thân")
        WaterButton("Gửi lời mời bảo hộ", onInvite, Modifier.fillMaxWidth(), enabled = enabled)
    }
    FrostCard("Bảo hộ cho người khác") {
        WaterField(controller.protectedPhone, { controller.protectedPhone = it }, "SĐT người nhờ bạn bảo hộ", placeholder = "SĐT người nhờ bạn")
        WaterButton("Xác nhận lời mời bảo hộ", onConfirm, Modifier.fillMaxWidth(), enabled = enabled)
    }
}
