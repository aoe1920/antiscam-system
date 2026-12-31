package vn.edu.hcmus.smartguard.ui.family

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import vn.edu.hcmus.smartguard.domain.Family
import vn.edu.hcmus.smartguard.domain.FamilyAlert
import vn.edu.hcmus.smartguard.domain.FamilyInvite
import vn.edu.hcmus.smartguard.domain.FamilyMember
import vn.edu.hcmus.smartguard.domain.OldLinks
import vn.edu.hcmus.smartguard.domain.PhoneFormat
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.ServerTime
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.theme.TabLabelStyle
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.Avatar
import vn.edu.hcmus.smartguard.ui.water.CardHeading
import vn.edu.hcmus.smartguard.ui.water.CornerBrush
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.MoreItem
import vn.edu.hcmus.smartguard.ui.water.MoreMenu
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.dashedEdge

private val RowShape = RoundedCornerShape(22.dp)
private val AlertShape = RoundedCornerShape(18.dp)
private val SentGlow = CornerBrush(0.35f, 0.30f, 0f to Color(0xFF4FD69A), 0.75f to Color(0xFF1D8A5E), 1f to Color(0xFF1D8A5E))

@Composable
fun FamilyTab(
    family: FamilyController,
    savedPhone: String,
    onEditPhone: (String) -> Unit,
    onSavePhone: () -> Unit,
    onSignIn: () -> Unit,
    onScanInviteQr: () -> Unit = {}
) {
    if (family.phone == null) {
        SignInCard(usedOldLinks = savedPhone.isNotBlank(), onSignIn = onSignIn)
        OwnNumberCard(savedPhone, onEditPhone, onSavePhone)
        return
    }
    family.notice?.let {
        Text(
            it.text,
            style = MaterialTheme.typography.titleSmall,
            color = if (it.error) Water.Danger else Water.Good,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
        )
    }
    when (val load = family.load) {
        FamilyLoad.Loading -> Note("Đang tải thông tin gia đình…")
        is FamilyLoad.Failed -> FrostCard(title = null) {
            ErrorText(load.message)
            WaterButton("Thử lại", onClick = family::refresh, kind = WaterButtonKind.Soft)
        }
        is FamilyLoad.Ready -> {
            val group = load.view.family
            if (load.view.invites.isNotEmpty()) InvitesCard(family, load.view.invites, inFamily = group != null)
            val sent = family.sentTo
            if (sent != null) {
                SentCard(sent, onMore = family::openInvite, onDone = family::closePanel)
            } else if (family.panel == FamilyPanel.INVITE && group != null) {
                FrostCard(title = null, gap = 16.dp) {
                    CardHeading("Mời thêm người thân")
                    InviteForm(family, onCancel = family::closePanel)
                }
            }
            FamilyQrCard(family, canInvite = group == null || group.isOwner, onScanInviteQr = onScanInviteQr)
            FamilyCard(family, group)
            family.historyOwner?.let { owner ->
                SharedHistoryCard(owner, family)
            }
            if (family.oldLinkNotes.isNotEmpty()) OldLinksCard(family.oldLinkNotes)
            if (group != null) AlertsCard(family.alerts)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FamilyQrCard(family: FamilyController, canInvite: Boolean, onScanInviteQr: () -> Unit) {
    val code = family.myCode
    FrostCard(title = null, gap = 12.dp) {
        CardHeading("Mã QR của tôi")
        Note("Mã hết hạn sau 10 phút, dùng một lần và không chứa số điện thoại của bạn. Người quét mã gửi lời mời và bạn vẫn phải bấm đồng ý.")
        if (code != null && !code.qr.isNullOrEmpty()) {
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                QrMatrixView(code.qr)
            }
            Note("Hiệu lực khoảng ${((code.expires_in_sec ?: 600) / 60).coerceAtLeast(1)} phút. Đưa người thân quét mã này.")
        }
        family.myCodeError?.let { ErrorText(it) }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            WaterButton(
                text = when {
                    family.myCodeBusy -> "Đang tạo…"
                    code != null -> "Tạo mã mới"
                    else -> "Hiện mã QR của tôi"
                },
                onClick = family::generateMyCode,
                enabled = !family.myCodeBusy,
                kind = WaterButtonKind.Soft,
                compact = true
            )
            if (canInvite) {
                WaterButton(
                    text = "Quét mã mời",
                    onClick = onScanInviteQr,
                    enabled = !family.busy,
                    compact = true
                )
            }
            if (code != null) {
                SmallButton("Ẩn mã", onClick = family::clearMyCode)
            }
        }
    }
}

@Composable
private fun SharedHistoryCard(owner: vn.edu.hcmus.smartguard.domain.FamilyMember, family: FamilyController) {
    FrostCard(title = null, gap = 10.dp) {
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            CardHeading("Cảnh báo nguy hiểm của ${owner.title}")
            Box(modifier = Modifier.weight(1f))
            SmallButton("Đóng", onClick = family::closeSharedHistory)
        }
        Note("Chỉ hiển thị các lượt cảnh báo Nguy hiểm (loại, mức và thời gian), không hiển thị nội dung tin nhắn riêng.")
        when {
            family.sharedHistoryBusy -> Note("Đang tải…")
            family.sharedHistoryError != null -> ErrorText(family.sharedHistoryError.orEmpty())
            family.sharedHistory.isEmpty() -> Note("Chưa có cảnh báo nguy hiểm nào được ghi nhận.")
            else -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                family.sharedHistory.forEach { item ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(AlertShape)
                            .background(Water.Now.row)
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            "${item.label ?: item.entity_type ?: "Cảnh báo"} · ${item.risk_level ?: "CRITICAL"}",
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = Water.Danger
                        )
                        ServerTime.parse(item.created_at)?.let {
                            Text(ServerTime.short(it), style = TinyStyle, color = Water.Ink2)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ErrorText(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.bodyMedium,
        fontWeight = FontWeight.Medium,
        color = Water.Danger,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
    )
}

@Composable
private fun SignInCard(usedOldLinks: Boolean, onSignIn: () -> Unit) {
    FrostCard(title = null, gap = 16.dp) {
        CardHeading("Gia đình")
        Note("Đăng nhập để tạo gia đình trên SmartGuard. Khi một người gặp số điện thoại hoặc tài khoản lừa đảo nguy hiểm, cả nhà nhận được cảnh báo ngay.")
        if (usedOldLinks) Note(OldLinks.SIGNED_OUT)
        WaterButton("Đăng nhập", onClick = onSignIn, modifier = Modifier.align(Alignment.End))
    }
}

@Composable
private fun OldLinksCard(notes: List<String>) {
    FrostCard(title = null, gap = 12.dp) {
        CardHeading("Liên kết bảo hộ kiểu cũ")
        notes.forEach { Note(it) }
    }
}

@Composable
private fun OwnNumberCard(phone: String, onEdit: (String) -> Unit, onSave: () -> Unit) {
    FrostCard(title = null, gap = 16.dp) {
        CardHeading("Số của bạn trên máy này")
        Note("Chưa đăng nhập vẫn gửi được SOS: lưu số của bạn để người thân biết ai đang cần giúp.")
        WaterFormField(
            label = "SĐT của bạn",
            value = phone,
            onValueChange = onEdit,
            placeholder = "Ví dụ 0987 654 321",
            keyboardOptions = PhoneKeyboard
        )
        WaterButton("Lưu số", onClick = onSave, kind = WaterButtonKind.Soft, modifier = Modifier.align(Alignment.End))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun InvitesCard(family: FamilyController, invites: List<FamilyInvite>, inFamily: Boolean) {
    FrostCard(title = null, gap = 16.dp) {
        CardHeading("Lời mời vào gia đình")
        if (inFamily) Note("Bạn đang ở một gia đình khác. Rời gia đình hiện tại trước khi đồng ý lời mời mới.")
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            invites.forEach { invite ->
                PersonRow(
                    pending = true,
                    below = {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            SmallButton(
                                "Đồng ý",
                                onClick = { family.respond(invite, true) },
                                kind = WaterButtonKind.Primary,
                                enabled = !family.busy && !inFamily
                            )
                            SmallButton("Từ chối", onClick = { family.respond(invite, false) }, enabled = !family.busy)
                        }
                    }
                ) {
                    Avatar(invite.mark, modifier = Modifier.clearAndSetSemantics { })
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                        Text("${invite.inviter} mời bạn vào gia đình", style = MaterialTheme.typography.titleMedium, color = Water.Ink)
                        Text(invite.detail, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SentCard(phone: String, onMore: () -> Unit, onDone: () -> Unit) {
    FrostCard(title = null) {
        Column(
            modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier.size(60.dp).clip(CircleShape).drawBehind { drawRect(SentGlow) },
                contentAlignment = Alignment.Center
            ) {
                Icon(WaterIcons.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(30.dp))
            }
            CardHeading("Đã gửi lời mời")
            Text(
                buildAnnotatedString {
                    append("Lời mời đã tới ")
                    withStyle(Strong) { append(PhoneFormat.format(phone)) }
                    append(". Người thân mở tab Gia đình trên web hoặc app SmartGuard để đồng ý.")
                },
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2,
                textAlign = TextAlign.Center
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SmallButton("Mời thêm người khác", onClick = onMore)
                SmallButton("Xong", onClick = onDone, kind = WaterButtonKind.Primary)
            }
        }
    }
}

@Composable
private fun InviteForm(family: FamilyController, onCancel: (() -> Unit)?) {
    val focus = LocalFocusManager.current
    WaterFormField(
        label = "Số điện thoại người thân",
        value = family.draft,
        onValueChange = family::editDraft,
        placeholder = "Ví dụ 0987 654 321",
        error = family.draftError,
        keyboardOptions = PhoneKeyboard
    )
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End),
        verticalAlignment = Alignment.CenterVertically
    ) {
        WaterButton(
            if (family.busy) "Đang gửi…" else "Gửi lời mời",
            onClick = {
                focus.clearFocus()
                family.invite()
            },
            enabled = !family.busy
        )
        if (onCancel != null) SmallButton("Thôi", onClick = onCancel)
    }
}

@Composable
private fun FamilyCard(family: FamilyController, group: Family?) {
    FrostCard(title = null, gap = 16.dp) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                CardHeading("Gia đình của tôi")
                if (group != null) Text(group.countText, style = MaterialTheme.typography.labelMedium, color = Water.Ink2)
            }
            if (group != null) {
                MoreMenu(
                    label = "Tác vụ gia đình",
                    items = buildList {
                        if (group.isOwner) add(MoreItem("Mời thêm người thân", onSelect = family::openInvite))
                        add(MoreItem("Rời gia đình", danger = true, onSelect = family::openLeave))
                    },
                    note = if (group.isOwner) null else "Chỉ chủ gia đình mới mời thêm người."
                )
            }
        }
        Note(
            if (group == null) {
                "Bạn chưa có gia đình. Mời người thân bằng số điện thoại để tạo gia đình; khi một người gặp đối tượng nguy hiểm, cả nhà đều được báo."
            } else {
                "Khi một người gặp đối tượng lừa đảo nguy hiểm, tất cả thành viên còn lại đều nhận được cảnh báo."
            }
        )
        if (group == null) {
            if (family.sentTo == null) {
                HorizontalDivider(color = Water.Hairline)
                Text(
                    "Tạo gia đình",
                    style = MaterialTheme.typography.titleMedium,
                    color = Water.Ink,
                    modifier = Modifier.semantics { heading() }
                )
                InviteForm(family, onCancel = null)
            }
            return@FrostCard
        }
        if (family.panel == FamilyPanel.LEAVE) {
            HorizontalDivider(color = Water.Hairline)
            Confirm(
                question = group.leaveQuestion,
                action = "Rời gia đình",
                enabled = !family.busy,
                onAction = family::leave,
                onCancel = family::closePanel
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            group.members.forEach { MemberRow(it, iAmOwner = group.isOwner, family = family) }
        }
    }
}

@Composable
private fun SmallButton(
    text: String,
    onClick: () -> Unit,
    kind: WaterButtonKind = WaterButtonKind.Soft,
    enabled: Boolean = true,
    tint: Color? = null
) = WaterButton(
    text,
    onClick = onClick,
    kind = kind,
    enabled = enabled,
    compact = true,
    minHeight = 36.dp,
    textSize = 13.5.sp,
    tint = tint
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Confirm(question: String, action: String, enabled: Boolean, onAction: () -> Unit, onCancel: () -> Unit) {
    Column(
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Note(question)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            SmallButton(action, onClick = onAction, enabled = enabled, tint = Water.Danger)
            SmallButton("Thôi", onClick = onCancel)
        }
    }
}

@Composable
private fun PersonRow(
    pending: Boolean,
    below: (@Composable () -> Unit)? = null,
    content: @Composable RowScope.() -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RowShape)
            .background(Water.Now.row)
            .then(
                if (pending) Modifier.dashedEdge(Water.Link.copy(alpha = 0.35f), corner = 22.dp)
                else Modifier.border(1.dp, Water.Now.rowEdge, RowShape)
            )
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            content = content
        )
        below?.invoke()
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MemberRow(member: FamilyMember, iAmOwner: Boolean, family: FamilyController) {
    val context = LocalContext.current
    val asking: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            HorizontalDivider(color = Water.Hairline)
            Confirm(
                question = member.removeQuestion,
                action = member.removeLabel,
                enabled = !family.busy,
                onAction = { family.remove(member) },
                onCancel = { family.ask(null) }
            )
        }
    }
    PersonRow(pending = !member.active, below = asking.takeIf { family.asking == member.phone }) {
        Avatar(member.mark, modifier = Modifier.clearAndSetSemantics { })
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    member.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = Water.Ink,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (member.isMe) Tag("Bạn", Water.Link, Water.Link.copy(alpha = 0.12f))
                if (member.isOwner) {
                    if (Water.Dark) Tag("Chủ gia đình", Water.Now.primaryInk, Water.Link) else Tag("Chủ gia đình", Color(0xFFF2F6FF), Color(0xFF1D3573))
                }
            }
            if (member.name != null) {
                Text(PhoneFormat.format(member.phone), style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
            }
            Text(
                member.stateText,
                style = TinyStyle,
                fontWeight = FontWeight.SemiBold,
                color = when {
                    !member.active -> Water.Now.warn
                    member.muted -> Water.Ink2
                    else -> Water.Good
                }
            )
            if (member.active && !member.isMe && member.canViewMyHistory) {
                Text("Đang xem được cảnh báo nguy hiểm của bạn", style = TinyStyle, color = Water.Link)
            }
        }
        if (!member.isMe) {
            MoreMenu(
                label = "Tuỳ chọn cho ${member.title}",
                items = buildList {
                    add(MoreItem("Gọi điện") { dial(context, member.phone) })
                    if (member.active) {
                        add(
                            MoreItem(if (member.muted) "Bật lại thông báo" else "Tắt thông báo", enabled = !family.busy) {
                                family.mute(member, !member.muted)
                            }
                        )
                        add(
                            MoreItem(
                                if (member.canViewMyHistory) "Tắt quyền xem lịch sử" else "Cho xem lịch sử cảnh báo",
                                enabled = !family.busy
                            ) {
                                family.setHistoryAccess(member, !member.canViewMyHistory)
                            }
                        )
                        if (member.sharesHistoryWithMe) {
                            add(MoreItem("Xem cảnh báo nguy hiểm") { family.openSharedHistory(member) })
                        }
                    }
                    if (iAmOwner) add(MoreItem(member.removeLabel, danger = true) { family.ask(member) })
                }
            )
        }
    }
}

@Composable
private fun Tag(text: String, ink: Color, ground: Color) {
    Text(
        text,
        style = TabLabelStyle,
        fontWeight = FontWeight.SemiBold,
        color = ink,
        modifier = Modifier.padding(top = 2.dp).clip(CircleShape).background(ground).padding(horizontal = 8.dp, vertical = 1.dp)
    )
}

@Composable
private fun AlertsCard(load: AlertLoad) {
    FrostCard(title = null, gap = 16.dp) {
        CardHeading("Cảnh báo gần đây")
        when (load) {
            AlertLoad.Loading -> Note("Đang tải…")
            AlertLoad.Failed -> Note("Chưa tải được cảnh báo gần đây.")
            is AlertLoad.Ready -> if (load.alerts.isEmpty()) {
                Note("Chưa có cảnh báo nào từ người thân.")
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { load.alerts.forEach { AlertRow(it) } }
            }
        }
    }
}

@Composable
private fun AlertRow(alert: FamilyAlert) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(AlertShape)
            .background(Water.Now.row)
            .drawBehind { drawRect(Color(0xFFC2333F), size = Size(4.dp.toPx(), size.height)) }
            .semantics(mergeDescendants = true) { }
            .padding(start = 18.dp, end = 14.dp, top = 10.dp, bottom = 10.dp)
    ) {
        Text(
            buildAnnotatedString {
                withStyle(Strong) { append(alert.who) }
                append(" gặp đối tượng nguy hiểm ")
                withStyle(Strong) { append(alert.entityText) }
                alert.score?.let {
                    withStyle(SpanStyle(color = Water.Ink2)) { append(" · điểm tín nhiệm ${RiskDisplay.formatScore(it)}/100") }
                }
            },
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink
        )
        alert.at?.let { Text(ServerTime.short(it), style = TinyStyle, color = Water.Ink2) }
    }
}

private val Strong = SpanStyle(fontWeight = FontWeight.SemiBold)
private val PhoneKeyboard = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done)

private fun dial(context: Context, phone: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone"))) }
}
