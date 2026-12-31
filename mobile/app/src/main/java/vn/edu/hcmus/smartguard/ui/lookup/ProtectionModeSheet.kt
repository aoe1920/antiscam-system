package vn.edu.hcmus.smartguard.ui.lookup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.ProtectionMode
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.water.WaterOptionRow
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

@Composable
fun ProtectionModeSheet(selected: ProtectionMode, onSelect: (ProtectionMode) -> Unit, onClose: () -> Unit) {
    WaterSheet(
        title = "Mức cảnh báo tin nhắn",
        subtitle = "Dùng khi bạn dán tin nhắn hoặc bài đăng để kiểm tra",
        onClose = onClose
    ) {
        Column(modifier = Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ProtectionMode.entries.forEach { mode ->
                WaterOptionRow(
                    label = mode.label,
                    detail = mode.detail,
                    selected = mode == selected,
                    onSelect = { onSelect(mode) },
                    detailStyle = MaterialTheme.typography.labelSmall
                )
            }
        }
        Note("Số điện thoại, tài khoản và đường dẫn nguy hiểm vẫn được cảnh báo như nhau ở cả hai mức.")
    }
}
