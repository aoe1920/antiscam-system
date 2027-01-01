package vn.edu.hcmus.smartguard.ui.report

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.remote.DisputeStatusDto
import vn.edu.hcmus.smartguard.domain.DisputeField
import vn.edu.hcmus.smartguard.domain.DisputeForm
import vn.edu.hcmus.smartguard.ui.home.DangerNote
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.CardHeading
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterPickButton
import vn.edu.hcmus.smartguard.ui.water.rememberImagePicker

@Composable
fun DisputePane(controller: ReportController) {
    val session by SessionStore.session.collectAsState()
    LaunchedEffect(session?.user?.userId) {
        if (session != null) controller.loadMyDisputes()
    }

    val receipt = controller.disputeReceipt
    if (receipt != null) {
        DisputeDoneCard(receipt = receipt, onRestart = controller::resetDispute)
        DisputeTrackerCard(controller, signedIn = session != null)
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
            placeholder = "UUID hoặc rep_xxxxxxxx",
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

        DocumentPickerRow(
            label = "Ảnh CCCD mặt trước (bắt buộc)",
            image = draft.frontImage,
            error = errors[DisputeField.CITIZEN_ID_FRONT],
            enabled = !busy,
            onPicked = controller::setDisputeFront,
            onError = { controller.setDisputeImageError(DisputeField.CITIZEN_ID_FRONT, it) }
        )

        DocumentPickerRow(
            label = "Ảnh CCCD mặt sau (bắt buộc)",
            image = draft.backImage,
            error = errors[DisputeField.CITIZEN_ID_BACK],
            enabled = !busy,
            onPicked = controller::setDisputeBack,
            onError = { controller.setDisputeImageError(DisputeField.CITIZEN_ID_BACK, it) }
        )

        DocumentPickerRow(
            label = "Giấy xác nhận ngân hàng (không bắt buộc)",
            image = draft.bankImage,
            error = errors[DisputeField.BANK_CONFIRMATION],
            enabled = !busy,
            onPicked = controller::setDisputeBank,
            onError = { controller.setDisputeImageError(DisputeField.BANK_CONFIRMATION, it) }
        )

        if (errors.isNotEmpty()) DangerNote("Còn ô chưa đúng hoặc thiếu ảnh giấy tờ. Kiểm tra lại các mục viền đỏ ở trên.")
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

    DisputeTrackerCard(controller, signedIn = session != null)
}

@Composable
private fun DocumentPickerRow(
    label: String,
    image: PickedImage?,
    error: String?,
    enabled: Boolean,
    onPicked: (PickedImage?) -> Unit,
    onError: (String) -> Unit
) {
    val pick = rememberImagePicker(onPicked = onPicked, onError = onError)
    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = Water.Ink)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            WaterPickButton(if (image == null) "Chọn ảnh" else "Đổi ảnh", onClick = pick, enabled = enabled)
            if (image != null) {
                WaterPickButton("Bỏ ảnh", onClick = { onPicked(null) }, enabled = enabled)
                Text(image.name, style = MaterialTheme.typography.labelSmall, color = Water.Ink2, modifier = Modifier.weight(1f))
            }
        }
        if (error != null) {
            Text(
                error,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
    }
}

@Composable
private fun DisputeTrackerCard(controller: ReportController, signedIn: Boolean) {
    val focusManager = LocalFocusManager.current
    FrostCard(title = null, gap = 12.dp) {
        CardHeading("Theo dõi trạng thái khiếu nại")
        WaterFormField(
            label = "Mã khiếu nại",
            value = controller.trackDisputeId,
            onValueChange = controller::editTrackDisputeId,
            placeholder = "Nhập mã khiếu nại đã nhận",
            enabled = !controller.trackBusy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Ascii, imeAction = ImeAction.Next)
        )
        WaterFormField(
            label = "Số điện thoại đã gửi",
            value = controller.trackPhone,
            onValueChange = controller::editTrackPhone,
            enabled = !controller.trackBusy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done)
        )
        controller.trackError?.let {
            Text(it, style = MaterialTheme.typography.labelSmall, color = Water.Danger)
        }
        WaterButton(
            text = if (controller.trackBusy) "Đang tra…" else "Xem trạng thái",
            onClick = {
                focusManager.clearFocus()
                controller.trackDispute()
            },
            kind = WaterButtonKind.Soft,
            enabled = !controller.trackBusy
        )
        controller.trackedDispute?.let { DisputeStatusRow(it) }

        if (signedIn && controller.myDisputes.isNotEmpty()) {
            HorizontalDivider(color = Water.Hairline, modifier = Modifier.padding(vertical = 4.dp))
            Text("Hồ sơ của tôi", style = MaterialTheme.typography.labelMedium, color = Water.Ink2)
            controller.myDisputes.forEach { DisputeStatusRow(it) }
        }
    }
}

@Composable
private fun DisputeStatusRow(item: DisputeStatusDto) {
    val statusText = when (item.status) {
        "ACCEPTED" -> "Đã chấp nhận gỡ nhãn"
        "REJECTED" -> "Đã từ chối"
        else -> "Đang xử lý"
    }
    val deadline = DisputeForm.formatDeadline(item.deadline_at)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Water.Now.row)
            .border(1.dp, Water.Now.rowEdge, RoundedCornerShape(14.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Text(
            "${item.dispute_id.orEmpty()} · $statusText",
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold,
            color = Water.Ink
        )
        if (deadline.isNotEmpty()) {
            Text(
                if (item.is_overdue == true) "Hạn: $deadline (đã quá hạn)" else "Hạn: $deadline",
                style = MaterialTheme.typography.labelSmall,
                color = if (item.is_overdue == true) Water.Danger else Water.Ink2
            )
        }
        item.resolution_note?.takeIf { it.isNotBlank() }?.let {
            Text("Kết luận: $it", style = MaterialTheme.typography.labelSmall, color = Water.Ink)
        }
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
