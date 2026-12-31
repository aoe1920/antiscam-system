package vn.edu.hcmus.smartguard.ui.account

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.home.PermissionActions
import vn.edu.hcmus.smartguard.ui.home.PermissionState
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterToggle

@Composable
fun ProtectionLayers(permissions: PermissionState, actions: PermissionActions) {
    val layers = permissions.layers
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "Lớp bảo vệ trên máy này",
            style = MaterialTheme.typography.titleSmall,
            color = Water.Ink,
            modifier = Modifier.semantics { heading() }
        )
        Note("Đang bật ${layers.count { it }}/${layers.size} lớp.")
        Column {
            LayerRow(
                icon = WaterIcons.Phone,
                title = "Lọc cuộc gọi",
                detail = if (permissions.callScreeningSupported) "Kiểm tra số lạ ngay khi máy đổ chuông." else "Cần Android 10 trở lên.",
                on = permissions.callScreening,
                enabled = permissions.callScreeningSupported,
                onClick = actions.callScreening
            )
            HorizontalDivider(color = Water.Hairline)
            if (permissions.callScreeningSupported) {
                LayerRow(
                    icon = WaterIcons.PhoneOff,
                    title = "Nút ngắt cuộc gọi",
                    detail = "Bấm một lần trên thẻ cảnh báo là ngắt. Cần quyền gọi điện và danh bạ. App không bao giờ tự ngắt.",
                    on = permissions.hangUp,
                    onClick = actions.hangUp
                )
                HorizontalDivider(color = Water.Hairline)
            }
            LayerRow(
                icon = WaterIcons.Message,
                title = "Đọc tin nhắn",
                detail = "Tìm số lạ, số tài khoản, đường dẫn trong thông báo SMS, Zalo, Messenger, Telegram, Viber, WhatsApp, Gmail.",
                on = permissions.notificationListener,
                onClick = actions.notificationListener
            )
            HorizontalDivider(color = Water.Hairline)
            LayerRow(
                icon = WaterIcons.Warning,
                title = "Cảnh báo nổi",
                detail = "Hiện thẻ cảnh báo đè lên app đang mở.",
                on = permissions.overlay,
                onClick = actions.overlay
            )
            HorizontalDivider(color = Water.Hairline)
            LayerRow(
                icon = WaterIcons.Bell,
                title = "Thông báo",
                detail = "Báo cả khi bạn không mở SmartGuard.",
                on = permissions.notifications,
                onClick = actions.notifications
            )
            HorizontalDivider(color = Water.Hairline)
            LayerRow(
                icon = WaterIcons.MapPin,
                title = "Vị trí, danh bạ",
                detail = "Báo kèm vị trí, bỏ qua số đã lưu.",
                on = permissions.locationAndContacts,
                onClick = actions.locationAndContacts
            )
            HorizontalDivider(color = Water.Hairline)
            GuideRow(
                icon = WaterIcons.ShieldCheck,
                title = "Tự khởi chạy (chạy nền)",
                detail = "Bật \"Tự khởi chạy\" trên Xiaomi/HyperOS để hệ thống không tự tắt cảnh báo tin nhắn, cuộc gọi.",
                onClick = actions.autostart
            )
            HorizontalDivider(color = Water.Hairline)
            GuideRow(
                icon = WaterIcons.Warning,
                title = "Không hạn chế pin",
                detail = "Chọn \"Không hạn chế\" để ứng dụng không bị đóng băng khi tắt màn hình.",
                onClick = actions.battery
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
private fun GuideRow(
    icon: ImageVector,
    title: String,
    detail: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClickLabel = "Mở cài đặt", onClick = onClick)
            .semantics(mergeDescendants = true) { }
            .padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = Water.Link, modifier = Modifier.size(20.dp))
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
            Text(detail, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        }
        Text("Mở cài đặt", style = MaterialTheme.typography.labelSmall, color = Water.Link)
    }
}

@Composable
private fun LayerRow(
    icon: ImageVector,
    title: String,
    detail: String,
    on: Boolean,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = enabled, role = Role.Button, onClickLabel = if (on) "Tắt trong Cài đặt" else "Bật", onClick = onClick)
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
