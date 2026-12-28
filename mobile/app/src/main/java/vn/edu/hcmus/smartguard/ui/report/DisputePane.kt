package vn.edu.hcmus.smartguard.ui.report

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.withStyle
import vn.edu.hcmus.smartguard.domain.DisputeField
import vn.edu.hcmus.smartguard.ui.home.DangerNote
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.CardHeading
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterFormField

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

    FrostCard(title = null) {
        CardHeading("Khiếu nại gỡ nhãn cảnh báo")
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
            modifier = Modifier.align(Alignment.End)
        )
    }
}

@Composable
private fun DisputeDoneCard(receipt: DisputeReceipt, onRestart: () -> Unit) {
    DoneCard(
        title = "Đã nhận khiếu nại",
        body = {
            append("Mã khiếu nại ")
            withStyle(CodeStyle) { append(receipt.id) }
            append(".")
            if (receipt.deadline.isNotEmpty()) append(" Hạn xử lý trước ${receipt.deadline}.")
        }
    ) {
        WaterButton(text = "Gửi khiếu nại khác", onClick = onRestart, kind = WaterButtonKind.Soft)
    }
}
