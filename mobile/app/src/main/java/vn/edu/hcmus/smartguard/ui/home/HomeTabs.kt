package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.GlassCard
import vn.edu.hcmus.smartguard.ui.water.NavyOrb
import vn.edu.hcmus.smartguard.ui.water.OrbColors
import vn.edu.hcmus.smartguard.ui.water.StatusOrb
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterTextField

private val DangerBanner = Brush.verticalGradient(listOf(Color(0xFFB42A33), Color(0xFF7A1620)))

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
    banner: String?,
    attachedEntity: String,
    sosEnabled: Boolean,
    onSos: () -> Unit
) {
    val runtimeGranted = permissions.notifications && permissions.location && permissions.contacts
    val checks = listOfNotNull(
        permissions.callScreening.takeIf { permissions.callScreeningSupported },
        permissions.notificationListener,
        permissions.overlay,
        runtimeGranted
    )
    val ready = checks.count { it }

    if (banner != null) {
        DangerNote(banner)
    }

    Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        StatusOrb(
            value = "$ready/${checks.size}",
            caption = if (ready == checks.size) "lớp bảo vệ đang bật" else "lớp bảo vệ, cần bật thêm",
            colors = NavyOrb,
            description = "Đã bật $ready trên ${checks.size} lớp bảo vệ"
        )
    }

    GlassCard("SOS khẩn cấp") {
        Text(
            if (attachedEntity.isBlank()) {
                "Báo ngay cho người thân đã xác nhận bảo hộ bạn."
            } else {
                "Báo ngay cho người thân đã xác nhận bảo hộ bạn, kèm nội dung đang tra cứu: ${attachedEntity.trim()}"
            },
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink2,
            maxLines = 4,
            overflow = TextOverflow.Ellipsis
        )
        WaterButton(
            "SOS",
            onClick = onSos,
            kind = WaterButtonKind.Danger,
            enabled = sosEnabled,
            minHeight = 60.dp,
            modifier = Modifier.fillMaxWidth()
        )
    }

    GlassCard("Quyền bảo vệ nền") {
        if (permissions.callScreeningSupported) {
            PermissionRow("Lọc cuộc gọi lạ", permissions.callScreening, "Cấp", actions.callScreening)
        } else {
            Text("– Lọc cuộc gọi lạ: cần Android 10 trở lên", style = MaterialTheme.typography.bodyMedium, color = Water.Ink2)
        }
        PermissionRow("Đọc thông báo tin nhắn", permissions.notificationListener, "Mở", actions.notificationListener)
        Text(
            "Đọc thông báo SMS, Zalo, Messenger, Telegram, Viber, WhatsApp, Gmail. SmartGuard chỉ trích " +
                "SĐT lạ, số tài khoản và đường dẫn để kiểm tra; không gửi nội dung tin nhắn và bỏ qua số có trong danh bạ.",
            style = MaterialTheme.typography.bodySmall,
            color = Water.Ink2
        )
        PermissionRow("Hiện cảnh báo đè màn hình", permissions.overlay, "Mở", actions.overlay)
        PermissionRow("Thông báo, vị trí SOS, danh bạ", runtimeGranted, actions.runtimeLabel, actions.runtime)
    }
}

@Composable
fun LookupTab(
    controller: HomeController,
    sosEnabled: Boolean,
    onLookup: () -> Unit,
    onScanQr: () -> Unit,
    onSos: () -> Unit
) {
    GlassCard("Kiểm chứng nhanh") {
        WaterTextField(
            value = controller.query,
            onValueChange = { controller.query = it },
            label = "SĐT, số tài khoản, đường dẫn hoặc mã VietQR"
        )
        WaterButton(
            "Tra cứu",
            onClick = onLookup,
            enabled = !controller.loading && controller.query.isNotBlank(),
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            WaterButton(
                "Quét QR",
                onClick = onScanQr,
                kind = WaterButtonKind.Outline,
                enabled = !controller.loading,
                modifier = Modifier.weight(1f)
            )
            WaterButton(
                "SOS",
                onClick = onSos,
                kind = WaterButtonKind.Danger,
                enabled = sosEnabled,
                modifier = Modifier.weight(1f)
            )
        }
    }
    controller.result?.let { ResultCard(it) }
}

@Composable
private fun ResultCard(result: LookupResult) {
    val risk = result.risk
    GlassCard("Kết quả kiểm tra") {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            StatusOrb(
                value = risk.score,
                caption = risk.caption,
                colors = risk.tone.orb(),
                description = "Điểm tín nhiệm ${risk.score}, ${risk.caption}, mức ${risk.label}"
            )
            Text(risk.label, style = MaterialTheme.typography.headlineSmall, color = Water.Ink, textAlign = TextAlign.Center)
            Text(
                result.subject,
                style = MaterialTheme.typography.titleMedium,
                color = Water.Ink,
                textAlign = TextAlign.Center,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis
            )
            Text(result.detail, style = MaterialTheme.typography.bodyMedium, color = Water.Ink2, textAlign = TextAlign.Center)
            if (risk.tone == RiskTone.CRITICAL || risk.tone == RiskTone.HIGH_RISK) {
                DangerNote("Dừng lại. Không chuyển tiền, không gửi mã OTP cho đến khi xác minh được người này.")
            }
        }
    }
}

@Composable
fun HistoryTab(controller: HomeController, onLoad: () -> Unit) {
    val items = controller.history
    GlassCard("Lịch sử kiểm chứng") {
        if (items == null) {
            Text("Bấm Tải lịch sử để xem các lần kiểm tra gần đây.", style = MaterialTheme.typography.bodyMedium, color = Water.Ink2)
        } else if (items.isEmpty()) {
            Text("Chưa có lượt kiểm tra nào.", style = MaterialTheme.typography.bodyMedium, color = Water.Ink2)
        }
        items?.forEach { item ->
            HistoryRow(
                value = item["entity_value"]?.toString().orEmpty().ifBlank { "?" },
                risk = RiskDisplay.of(
                    riskLevel = item["risk_level"] as? String,
                    creditScore = (item["credit_score"] as? Number)?.toDouble(),
                    whitelisted = item["is_whitelisted"] as? Boolean
                )
            )
        }
        WaterButton(
            "Tải lịch sử",
            onClick = onLoad,
            kind = WaterButtonKind.Outline,
            enabled = !controller.loading,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
private fun HistoryRow(value: String, risk: RiskDisplay) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(Color(0x14FFFFFF))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(modifier = Modifier.size(10.dp).clip(CircleShape).background(risk.tone.accent()))
        Column(modifier = Modifier.weight(1f)) {
            Text(value, style = MaterialTheme.typography.bodyMedium, color = Water.Ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(risk.label, style = MaterialTheme.typography.labelMedium, color = Water.Ink2)
        }
        Text(risk.score, style = MaterialTheme.typography.titleMedium, color = Water.Ink)
    }
}

@Composable
fun FamilyTab(controller: HomeController, onSave: () -> Unit, onInvite: () -> Unit, onConfirm: () -> Unit) {
    val enabled = !controller.loading
    GlassCard("SĐT của bạn") {
        WaterTextField(controller.userPhone, { controller.userPhone = it }, "SĐT của bạn")
        WaterButton("Lưu SĐT của tôi", onSave, Modifier.fillMaxWidth(), WaterButtonKind.Outline, enabled)
    }
    GlassCard("Nhờ người thân bảo hộ") {
        WaterTextField(controller.guardianPhone, { controller.guardianPhone = it }, "SĐT người thân bảo hộ")
        WaterButton("Gửi lời mời bảo hộ", onInvite, Modifier.fillMaxWidth(), WaterButtonKind.Primary, enabled)
    }
    GlassCard("Bảo hộ cho người khác") {
        WaterTextField(controller.protectedPhone, { controller.protectedPhone = it }, "SĐT người nhờ bạn bảo hộ")
        WaterButton("Xác nhận lời mời bảo hộ", onConfirm, Modifier.fillMaxWidth(), WaterButtonKind.Outline, enabled)
    }
}

@Composable
private fun DangerNote(text: String) {
    val shape = RoundedCornerShape(24.dp)
    Text(
        text = text,
        style = MaterialTheme.typography.titleSmall,
        color = Water.Ink,
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(DangerBanner)
            .border(1.dp, Color(0x66FFFFFF), shape)
            .padding(16.dp)
    )
}

@Composable
private fun PermissionRow(label: String, granted: Boolean, actionLabel: String, onAction: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = if (granted) "✔" else "✖",
            style = MaterialTheme.typography.titleMedium,
            color = if (granted) Water.Safe else Water.Danger,
            modifier = Modifier.semantics { contentDescription = if (granted) "Đã bật" else "Chưa bật" }
        )
        Text(label, style = MaterialTheme.typography.titleSmall, color = Water.Ink, modifier = Modifier.weight(1f))
        if (!granted) WaterButton(actionLabel, onClick = onAction, kind = WaterButtonKind.Outline)
    }
}

private fun RiskTone.orb(): OrbColors = when (this) {
    RiskTone.SAFE -> OrbColors(Color(0xFF1D8A5E), Color(0xFF14704B), Color(0xFF0C4F35))
    RiskTone.UNKNOWN -> OrbColors(Color(0xFF647C9C), Color(0xFF3B506E), Color(0xFF1E2D42))
    RiskTone.CAUTION -> OrbColors(Color(0xFFB07A0C), Color(0xFF8A5F08), Color(0xFF6A4705))
    RiskTone.HIGH_RISK -> OrbColors(Color(0xFFC9602A), Color(0xFF9E4619), Color(0xFF6B2C0C))
    RiskTone.CRITICAL -> OrbColors(Color(0xFFE0565C), Color(0xFFA3202B), Color(0xFF5E0E17))
}

private fun RiskTone.accent(): Color = when (this) {
    RiskTone.SAFE -> Color(0xFF7EE0B0)
    RiskTone.UNKNOWN -> Color(0xFF9EC5E8)
    RiskTone.CAUTION -> Color(0xFFFFD166)
    RiskTone.HIGH_RISK -> Color(0xFFFFA774)
    RiskTone.CRITICAL -> Color(0xFFFF7B7B)
}
