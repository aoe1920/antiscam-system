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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

private val RowShape = RoundedCornerShape(22.dp)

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
        onClose = onDone,
        tall = 0.86f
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

            SetupRow(
                icon = WaterIcons.PhoneOff,
                title = "Nút ngắt cuộc gọi",
                detail = "Cho phép \"gọi điện\" và \"danh bạ\" để thẻ cảnh báo có nút ngắt. App không bao giờ tự ngắt hay tự gọi.",
                granted = permissions.hangUp,
                actionLabel = "Bật ngay",
                onAction = actions.hangUp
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
            title = "Hiện thẻ cảnh báo",
            detail = "Hiện đè lên app đang mở khi có cuộc gọi, tin nhắn lừa đảo.",
            granted = permissions.overlay,
            actionLabel = "Bật ngay",
            onAction = actions.overlay
        )

        SetupRow(
            icon = WaterIcons.Bell,
            title = "Thông báo SOS & Vị trí",
            detail = "Nhận báo động từ người thân và gửi GPS khi cần.",
            granted = runtimeGranted,
            actionLabel = "Bật ngay",
            onAction = actions.allRuntime
        )

        WaterButton(
            text = if (allCoreGranted) "Hoàn tất, vào ứng dụng" else "Để sau, vào ứng dụng ngay",
            onClick = onDone,
            kind = if (allCoreGranted) WaterButtonKind.Primary else WaterButtonKind.Soft,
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
            .background(Water.Now.row)
            .border(1.dp, if (granted) Water.Good.copy(alpha = 0.5f) else Water.Now.rowEdge, RowShape)
            .padding(horizontal = 14.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            if (granted) WaterIcons.CheckCircle else icon,
            contentDescription = null,
            tint = if (granted) Water.Good else Water.Link,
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
                color = Water.Good
            )
        } else {
            WaterButton(
                text = actionLabel,
                onClick = onAction,
                kind = WaterButtonKind.Primary,
                compact = true
            )
        }
    }
}
