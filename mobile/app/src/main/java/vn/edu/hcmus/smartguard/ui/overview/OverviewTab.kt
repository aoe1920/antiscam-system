package vn.edu.hcmus.smartguard.ui.overview

import android.provider.Settings
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlinx.coroutines.delay
import vn.edu.hcmus.smartguard.domain.DayLabel
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.LookupMode
import vn.edu.hcmus.smartguard.domain.ScamTips
import vn.edu.hcmus.smartguard.ui.home.Capsule
import vn.edu.hcmus.smartguard.ui.home.DangerNote
import vn.edu.hcmus.smartguard.ui.home.HomeController
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.home.PermissionActions
import vn.edu.hcmus.smartguard.ui.home.PermissionState
import vn.edu.hcmus.smartguard.ui.theme.CapsuleSubStyle
import vn.edu.hcmus.smartguard.ui.theme.CapsuleTitleStyle
import vn.edu.hcmus.smartguard.ui.theme.CircleDigitsStyle
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.CappedText
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.NavyOrb
import vn.edu.hcmus.smartguard.ui.water.ScoreOrb
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterToggle
import vn.edu.hcmus.smartguard.ui.water.frost
import vn.edu.hcmus.smartguard.ui.water.isTight
import vn.edu.hcmus.smartguard.ui.water.mist
import vn.edu.hcmus.smartguard.ui.water.slate
import vn.edu.hcmus.smartguard.ui.water.tightRoom

private const val TIP_INTERVAL_MS = 6_000L
private const val TICKS = 56

data class OverviewActions(
    val openToday: () -> Unit,
    val openMap: () -> Unit,
    val lookup: (LookupMode) -> Unit,
    val scanQr: () -> Unit,
    val report: () -> Unit,
    val history: () -> Unit,
    val sos: () -> Unit
)

@Composable
fun OverviewTab(
    controller: HomeController,
    today: DayStats?,
    dayKey: String,
    permissions: PermissionState,
    permissionActions: PermissionActions,
    areaOn: Boolean,
    onArea: (Boolean) -> Unit,
    sosEnabled: Boolean,
    stage: Dp,
    actions: OverviewActions
) {
    Column(modifier = Modifier.centredIn(stage)) {
        controller.banner?.let {
            DangerNote(
                text = it.text,
                lead = "${it.source.title}:",
                icon = ImageVector.vectorResource(it.source.icon),
                onDismiss = controller::dismissBanner
            )
            Spacer(Modifier.height(18.dp))
        }
        TipsCapsule(today?.total, dayKey, actions.openToday)
        Spacer(Modifier.height(22.dp))
        StatCircles(today, areaOn, onArea, actions.openToday)
        Spacer(Modifier.height(24.dp))
        QuickDock(actions)
        if (areaOn) {
            Spacer(Modifier.height(14.dp))
            MapPill(actions.openMap)
        }
    }
    SosCard(controller.sosEntity, sosEnabled, actions.sos)
    ProtectionCard(permissions, permissionActions)
}

private fun Modifier.centredIn(stage: Dp): Modifier = layout { measurable, constraints ->
    val block = measurable.measure(constraints)
    val above = ((stage.roundToPx() - block.height) / 2).coerceAtLeast(0)
    layout(block.width, block.height + above) { block.place(0, above) }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TipsCapsule(total: Int?, dayKey: String, onOpen: () -> Unit) {
    val resolver = LocalContext.current.contentResolver
    val moving = remember { Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
    val pager = rememberPagerState { ScamTips.size }
    if (moving) {
        LaunchedEffect(pager.settledPage) {
            delay(TIP_INTERVAL_MS)
            if (!pager.isScrollInProgress) pager.animateScrollToPage((pager.settledPage + 1) % ScamTips.size)
        }
    }
    val day = DayLabel.of(dayKey)
    Capsule {
        ScoreOrb(
            value = total?.toString() ?: "–",
            caption = "lượt kiểm chứng\n$day",
            colors = NavyOrb,
            description = if (total == null) "Số lượt kiểm chứng, $day: đang tải" else "$total lượt kiểm chứng, $day",
            size = if (isTight(LocalConfiguration.current.screenWidthDp, 1f)) 112.dp else 128.dp,
            onClick = onOpen
        )
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            HorizontalPager(state = pager, beyondBoundsPageCount = ScamTips.size, pageSpacing = 12.dp) { page ->
                val item = ScamTips[page]
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        "Mẹo phòng tránh · ${item.tag}",
                        style = CapsuleSubStyle,
                        color = Water.Ink2,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(item.title, style = CapsuleTitleStyle, color = Water.Ink)
                    Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        Icon(
                            WaterIcons.Tip,
                            contentDescription = null,
                            tint = Water.Ink2,
                            modifier = Modifier.padding(top = 2.dp).size(12.dp)
                        )
                        Text(item.tip, style = TinyStyle.copy(lineBreak = LineBreak.Heading), color = Water.Ink2)
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth().clearAndSetSemantics { },
                horizontalArrangement = Arrangement.Center
            ) {
                val dotRoom = if (tightRoom()) 12.dp else 18.dp
                repeat(ScamTips.size) { index ->
                    val active = index == pager.currentPage
                    Box(Modifier.width(if (active) 18.dp else dotRoom), contentAlignment = Alignment.Center) {
                        Box(
                            Modifier
                                .size(width = if (active) 18.dp else 6.dp, height = 6.dp)
                                .background(if (active) Water.Now.dot else Water.Now.dotOff, CircleShape)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StatCircles(today: DayStats?, areaOn: Boolean, onArea: (Boolean) -> Unit, onOpen: () -> Unit) {
    val safe = today?.safePercent
    val tight = tightRoom()
    val circle = (LocalConfiguration.current.screenWidthDp * 0.26f).coerceIn(112f, 158f).dp
    val opens = Modifier.clickable(role = Role.Button, onClickLabel = "Mở chi tiết", onClick = onOpen)
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally)
    ) {
        StatCircle(circle, opens.semantics(mergeDescendants = true) { contentDescription = if (today == null) "Nguy hiểm hôm nay: đang tải" else "Nguy hiểm hôm nay: ${today.dangerous}" }) {
            CircleLabel("Nguy hiểm")
            Icon(WaterIcons.WarningThin, contentDescription = null, tint = Water.OnDark, modifier = Modifier.padding(top = 6.dp, bottom = 1.dp).size(28.dp))
            Text(today?.dangerous?.toString() ?: "–", style = CircleDigitsStyle, color = Water.OnDark)
        }
        StatCircle(
            circle,
            opens
                .semantics(mergeDescendants = true) {
                    contentDescription = if (safe == null) "An toàn hôm nay: chưa có số liệu" else "An toàn hôm nay: $safe%"
                }
                .tickRing(safe ?: 0)
        ) {
            CircleLabel("An toàn")
            Text(if (safe == null) "–" else "$safe%", style = CircleDigitsStyle, color = Water.OnDark, modifier = Modifier.padding(top = 3.dp))
        }
        StatCircle(
            circle,
            Modifier
                .toggleable(value = areaOn, role = Role.Switch, onValueChange = onArea)
                .semantics { contentDescription = "Cảnh báo 3 km" }
        ) {
            val dim = Modifier.alpha(if (areaOn) 1f else 0.52f)
            CircleLabel(if (tight) "3 km" else "Cảnh báo 3 km", dim.clearAndSetSemantics { })
            Icon(WaterIcons.MapPinThin, contentDescription = null, tint = Water.OnDark, modifier = dim.padding(top = 6.dp, bottom = 4.dp).size(26.dp))
            WaterToggle(areaOn)
        }
    }
}

@Composable
private fun RowScope.StatCircle(size: Dp, modifier: Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .weight(1f, fill = false)
            .widthIn(max = size)
            .aspectRatio(1f)
            .mist(CircleShape)
            .then(modifier),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        CappedText { content() }
    }
}

@Composable
private fun CircleLabel(text: String, modifier: Modifier = Modifier) {
    Text(text, style = CapsuleSubStyle, color = Water.OnDark2, textAlign = TextAlign.Center, maxLines = 1, modifier = modifier)
}

@Composable
private fun Modifier.tickRing(percent: Int): Modifier {
    val lit = (percent.coerceIn(0, 100) / 100f * TICKS).roundToInt()
    val on = Water.Now.tick
    val off = Water.Now.tickOff
    return drawBehind {
        val unit = (size.minDimension - 10.dp.toPx()) / 140f
        repeat(TICKS) { index ->
            val angle = index.toDouble() / TICKS * PI * 2 - PI / 2
            val way = Offset(cos(angle).toFloat(), sin(angle).toFloat()) * unit
            drawLine(if (index < lit) on else off, center + way * 57f, center + way * 64f, 1.6f * unit, StrokeCap.Round)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun QuickDock(actions: OverviewActions) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        DockPill("Tra SĐT", WaterIcons.Phone) { actions.lookup(LookupMode.PHONE) }
        DockPill("Tra STK", WaterIcons.Card) { actions.lookup(LookupMode.BANK) }
        DockButton("Quét QR", WaterIcons.Qr, actions.scanQr)
        DockButton("Tố cáo", WaterIcons.Flag, actions.report)
        DockButton("Lịch sử", WaterIcons.History, actions.history)
    }
}

@Composable
private fun DockPill(label: String, icon: ImageVector, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .slate(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .heightIn(min = 40.dp)
            .padding(start = 5.dp, end = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        DockIcon(icon)
        Text(label, style = TinyStyle, color = Water.OnDark)
    }
}

@Composable
private fun DockButton(label: String, icon: ImageVector, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .size(40.dp)
            .slate(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) { DockIcon(icon) }
}

@Composable
private fun DockIcon(icon: ImageVector) {
    Box(modifier = Modifier.size(30.dp).clip(CircleShape).background(Water.Now.well), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = null, tint = Water.OnDark2, modifier = Modifier.size(15.dp))
    }
}

@Composable
private fun MapPill(onClick: () -> Unit) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
        Row(
            modifier = Modifier
                .frost(CircleShape)
                .clickable(role = Role.Button, onClick = onClick)
                .heightIn(min = 40.dp)
                .padding(horizontal = 19.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(WaterIcons.Map, contentDescription = null, tint = Water.Ink, modifier = Modifier.size(16.dp))
            Text("Xem bản đồ cảnh báo 3 km", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Medium, color = Water.Ink)
        }
    }
}

@Composable
private fun SosCard(entity: String, enabled: Boolean, onSos: () -> Unit) {
    FrostCard(title = null) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("SOS khẩn cấp", style = MaterialTheme.typography.titleMedium, color = Water.Ink)
                Text(
                    if (entity.isBlank()) "Báo ngay cho người thân của bạn." else "Báo ngay cho người thân, kèm nội dung đang tra: $entity",
                    style = MaterialTheme.typography.labelSmall,
                    color = Water.Ink2,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis
                )
            }
            WaterButton("Gửi SOS", onClick = onSos, kind = WaterButtonKind.Danger, enabled = enabled, minHeight = 44.dp)
        }
    }
}

@Composable
private fun ProtectionCard(permissions: PermissionState, actions: PermissionActions) {
    val runtimeOn = permissions.notifications && permissions.location && permissions.contacts
    val layers = listOfNotNull(
        permissions.callScreening.takeIf { permissions.callScreeningSupported },
        permissions.notificationListener,
        permissions.overlay,
        runtimeOn
    )
    FrostCard("Lớp bảo vệ trên máy này") {
        Note("Đang bật ${layers.count { it }}/${layers.size} lớp.")
        Column {
            LayerRow(
                icon = WaterIcons.Phone,
                title = "Lọc cuộc gọi",
                detail = if (permissions.callScreeningSupported) "Kiểm tra số lạ ngay khi máy đổ chuông." else "Cần Android 10 trở lên.",
                on = permissions.callScreening,
                enabled = permissions.callScreeningSupported,
                onEnable = actions.callScreening
            )
            HorizontalDivider(color = Water.Hairline)
            LayerRow(
                icon = WaterIcons.Message,
                title = "Đọc tin nhắn",
                detail = "Tìm số lạ, số tài khoản, đường dẫn trong thông báo SMS, Zalo, Messenger, Telegram, Viber, WhatsApp, Gmail.",
                on = permissions.notificationListener,
                onEnable = actions.notificationListener
            )
            HorizontalDivider(color = Water.Hairline)
            LayerRow(
                icon = WaterIcons.Warning,
                title = "Cảnh báo nổi",
                detail = "Hiện khung đỏ đè lên màn hình khi gặp nguy hiểm.",
                on = permissions.overlay,
                onEnable = actions.overlay
            )
            HorizontalDivider(color = Water.Hairline)
            LayerRow(
                icon = WaterIcons.Bell,
                title = "Thông báo, vị trí, danh bạ",
                detail = "Nhận SOS của người thân, gửi vị trí khi cần, bỏ qua số đã lưu.",
                on = runtimeOn,
                onEnable = actions.runtime
            )
        }
        Text(
            "App không gửi nội dung tin nhắn đi. Khi phát hiện nguy hiểm, app tự báo cho người thân của bạn.",
            style = MaterialTheme.typography.labelSmall,
            color = Water.Ink2
        )
    }
}

@Composable
private fun LayerRow(
    icon: ImageVector,
    title: String,
    detail: String,
    on: Boolean,
    enabled: Boolean = true,
    onEnable: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = enabled && !on, role = Role.Button, onClickLabel = "Bật", onClick = onEnable)
            .semantics(mergeDescendants = true) { stateDescription = if (on) "Đã bật" else "Chưa bật" }
            .padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = Water.Link, modifier = Modifier.size(20.dp))
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
            Text(detail, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        }
        if (enabled) WaterToggle(on)
    }
}
