package vn.edu.hcmus.smartguard.ui.report

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.DisputeField
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.ui.home.DangerNote
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.home.orb
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons

@Composable
fun DisputePane(controller: ReportController) {
    val receipt = controller.disputeReceipt
    if (receipt != null) {
        DisputeDoneCard(receipt = receipt, onRestart = controller::resetDispute)
        return
    }

    val focusManager = LocalFocusManager.current
    val draft = controller.disputeDraft
    val errors = controller.disputeErrors
    val busy = controller.disputeSubmitting

    FrostCard(title = "Khiếu nại gỡ nhãn cảnh báo") {
        Note("Dành cho chủ tài khoản hoặc số điện thoại bị gắn nhãn nhầm. Hồ sơ được xử lý trong 48 giờ làm việc.")

        WaterFormField(
            label = "Mã báo cáo bị khiếu nại",
            value = draft.reportId,
            onValueChange = controller::setDisputeReportId,
            placeholder = "Mã hồ sơ nhận được khi tố cáo",
            error = errors[DisputeField.REPORT_ID],
            maxLines = 2,
            enabled = !busy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Ascii, imeAction = ImeAction.Next)
        )

        WaterFormField(
            label = "Họ và tên chủ tài khoản",
            value = draft.name,
            onValueChange = controller::setDisputeName,
            error = errors[DisputeField.NAME],
            enabled = !busy,
            keyboardOptions = KeyboardOptions(
                capitalization = KeyboardCapitalization.Words,
                keyboardType = KeyboardType.Text,
                imeAction = ImeAction.Next
            )
        )

        WaterFormField(
            label = "Số điện thoại liên hệ",
            value = draft.phone,
            onValueChange = controller::setDisputePhone,
            error = errors[DisputeField.PHONE],
            enabled = !busy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Next)
        )

        WaterFormField(
            label = "Số CCCD",
            value = draft.citizenId,
            onValueChange = controller::setDisputeCitizenId,
            hint = "Hệ thống chỉ lưu mã băm SHA-256 của số CCCD, không lưu số gốc.",
            error = errors[DisputeField.CITIZEN_ID],
            enabled = !busy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next)
        )

        WaterFormField(
            label = "Lý do khiếu nại",
            value = draft.reason,
            onValueChange = controller::setDisputeReason,
            placeholder = "Giải thích giao dịch hợp pháp, kèm thông tin đối chiếu nếu có",
            error = errors[DisputeField.REASON],
            minLines = 3,
            maxLines = 6,
            enabled = !busy,
            keyboardOptions = KeyboardOptions(
                capitalization = KeyboardCapitalization.Sentences,
                keyboardType = KeyboardType.Text
            )
        )

        if (errors.isNotEmpty()) DangerNote("Còn ô chưa đúng. Kiểm tra lại các ô viền đỏ ở trên.")
        controller.disputeFailure?.let {
            Text(
                it,
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }

        WaterButton(
            text = if (busy) "Đang gửi…" else "Gửi khiếu nại",
            onClick = {
                focusManager.clearFocus()
                controller.submitDispute()
            },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
private fun DisputeDoneCard(receipt: DisputeReceipt, onRestart: () -> Unit) {
    FrostCard(title = null) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .semantics { liveRegion = LiveRegionMode.Polite },
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    WaterIcons.CheckCircle,
                    contentDescription = null,
                    tint = RiskTone.SAFE.orb().mid,
                    modifier = Modifier.size(28.dp)
                )
                Text(
                    "Đã nhận khiếu nại",
                    style = MaterialTheme.typography.titleMedium,
                    color = Water.Ink,
                    modifier = Modifier.semantics { heading() }
                )
            }
            Text("Mã khiếu nại", style = MaterialTheme.typography.labelMedium, color = Water.Ink2)
            Text(receipt.id, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
            if (receipt.deadline.isNotEmpty()) {
                Text(
                    "Hạn xử lý trước ${receipt.deadline}.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Water.Ink2
                )
            }
        }
        WaterButton(
            text = "Gửi khiếu nại khác",
            onClick = onRestart,
            modifier = Modifier.fillMaxWidth()
        )
    }
}
