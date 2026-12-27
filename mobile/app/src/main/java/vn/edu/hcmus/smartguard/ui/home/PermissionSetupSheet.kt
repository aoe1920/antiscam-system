package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

private val RowShape = RoundedCornerShape(22.dp)
private val RowBg = Color(0xFFFFFFFF)
private val RowBorder = Color(0x1A1D2536)
private val GrantedGreen = Color(0xFF1D8A5E)
private val GrantedBg = Color(0x181D8A5E)

@Composable
fun PermissionSetupSheet(
    permissions: PermissionState,
    actions: PermissionActions,
    onDone: () -> Unit
) {
    val allCoreGranted = PermissionChecker.coreReady(permissions)
    val runtimeGranted = permissions.notifications && permissions.location

    WaterSheet(
        title = "Bật bảo vệ tự động",
        subtitle = "Chỉ cần làm một lần để máy tự cảnh báo khi có lừa đảo",
        onClose = onDone
    ) {
        Text(
            "Nhấn \"Bật ngay\" ở từng mục bên dưới. Bạn vẫn có thể bỏ qua và vào tra cứu bình thường.",
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink2
        )

        if (permissions.callScreeningSupported) {
            SetupRow(
                icon = WaterIcons.Phone,
                title = "Cảnh báo cuộc gọi lừa đảo",
                detail = "Kiểm tra số lạ ngay khi máy đổ chuông.",
                granted = permissions.callScreening,
                actionLabel = "Bật ngay",
                onAction = actions.callScreening
            )
        }

        SetupRow(
            icon = WaterIcons.Message,
            title = "Cảnh báo tin nhắn đáng ngờ",
            detail = "Phát hiện nội dung lừa đảo từ thông báo đến.",
            granted = permissions.notificationListener,
            actionLabel = "Bật ngay",
            onAction = actions.notificationListener
        )

        SetupRow(
            icon = WaterIcons.Warning,
            title = "Hiện khung cảnh báo đỏ",
            detail = "Cho phép bật khung cảnh báo nổi đè màn hình.",
            granted = permissions.overlay,
            actionLabel = "Bật ngay",
            onAction = actions.overlay
        )

        SetupRow(
            icon = WaterIcons.Bell,
            title = "Thông báo SOS & Vị trí",
            detail = "Nhận báo động từ người thân và gửi GPS khi cần.",
            granted = runtimeGranted,
            actionLabel = actions.runtimeLabel,
            onAction = actions.runtime
        )

        WaterButton(
            text = if (allCoreGranted) "Hoàn tất, vào ứng dụng" else "Để sau, vào ứng dụng ngay",
            onClick = onDone,
            kind = if (allCoreGranted) WaterButtonKind.Primary else WaterButtonKind.Soft,
            minHeight = 52.dp,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
private fun SetupRow(
    icon: ImageVector,
    title: String,
    detail: String,
    granted: Boolean,
    actionLabel: String,
    onAction: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RowShape)
            .background(if (granted) GrantedBg else RowBg)
            .border(1.dp, if (granted) GrantedGreen.copy(alpha = 0.3f) else RowBorder, RowShape)
            .padding(horizontal = 14.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            if (granted) WaterIcons.CheckCircle else icon,
            contentDescription = null,
            tint = if (granted) GrantedGreen else Water.Link,
            modifier = Modifier.size(26.dp)
        )
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                title,
                style = MaterialTheme.typography.titleSmall,
                color = Water.Ink,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                detail,
                style = MaterialTheme.typography.bodySmall,
                color = Water.Ink2
            )
        }
        if (granted) {
            Text(
                "Đã bật",
                style = MaterialTheme.typography.labelMedium,
                color = GrantedGreen
            )
        } else {
            WaterButton(
                text = actionLabel,
                onClick = onAction,
                kind = WaterButtonKind.Primary,
                minHeight = 42.dp
            )
        }
    }
}
