package vn.edu.hcmus.smartguard.ui.report

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.domain.IncidentType
import vn.edu.hcmus.smartguard.domain.ReportDraft
import vn.edu.hcmus.smartguard.domain.ReportField
import vn.edu.hcmus.smartguard.domain.ReportForm
import vn.edu.hcmus.smartguard.domain.ReportTargetType
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.ui.home.orb
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented
import vn.edu.hcmus.smartguard.ui.water.rememberImagePicker

private val OptionShape = RoundedCornerShape(18.dp)
private const val PREVIEW_MAX_SIDE = 720

@Composable
fun ReportWizard(controller: ReportController) {
    val receipt = controller.reportReceipt
    if (receipt != null) {
        ReportDoneCard(receipt = receipt, onRestart = controller::resetReport)
        return
    }

    val focusManager = LocalFocusManager.current
    val step = controller.reportStep
    val draft = controller.reportDraft
    val errors = controller.reportErrors
    val busy = controller.reportSubmitting
    val stepTitle = ReportForm.STEP_TITLES.getOrElse(step) { ReportForm.STEP_TITLES.first() }

    FrostCard(title = "Bước ${step + 1}/3: $stepTitle") {
        StepProgressBar(currentStep = step)

        when (step) {
            0 -> TargetStep(
                draft = draft,
                error = errors[ReportField.TARGET_VALUE],
                enabled = !busy,
                onSelectType = controller::selectTargetType,
                onChangeValue = controller::setTargetValue
            )
            1 -> IncidentStep(
                draft = draft,
                incidentError = errors[ReportField.INCIDENT],
                descriptionError = errors[ReportField.DESCRIPTION],
                enabled = !busy,
                onSelectIncident = controller::selectIncident,
                onChangeDescription = controller::setDescription
            )
            else -> EvidenceStep(
                draft = draft,
                evidenceError = errors[ReportField.EVIDENCE],
                agreedError = errors[ReportField.AGREED],
                enabled = !busy,
                onPickedEvidence = controller::setEvidence,
                onEvidenceError = controller::setEvidenceError,
                onChangeAgreed = controller::setAgreed
            )
        }

        controller.reportFailure?.let {
            Text(
                it,
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }

        if (step == 0) {
            WaterButton(
                text = "Tiếp tục",
                onClick = {
                    focusManager.clearFocus()
                    controller.nextReportStep()
                },
                enabled = !busy,
                trailing = WaterIcons.Forward,
                modifier = Modifier.fillMaxWidth()
            )
        } else {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                WaterButton(
                    text = "Quay lại",
                    onClick = {
                        focusManager.clearFocus()
                        controller.previousReportStep()
                    },
                    kind = WaterButtonKind.Soft,
                    enabled = !busy,
                    leading = WaterIcons.Back,
                    modifier = Modifier.weight(1f)
                )
                if (step == 1) {
                    WaterButton(
                        text = "Tiếp tục",
                        onClick = {
                            focusManager.clearFocus()
                            controller.nextReportStep()
                        },
                        enabled = !busy,
                        trailing = WaterIcons.Forward,
                        modifier = Modifier.weight(1f)
                    )
                } else {
                    WaterButton(
                        text = if (busy) "Đang gửi…" else "Gửi tố cáo",
                        onClick = {
                            focusManager.clearFocus()
                            controller.submitReport()
                        },
                        enabled = !busy,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

@Composable
private fun StepProgressBar(currentStep: Int) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clearAndSetSemantics { },
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        ReportForm.STEP_TITLES.indices.forEach { index ->
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(4.dp)
                    .clip(CircleShape)
                    .background(if (index <= currentStep) Water.Navy else Water.Hairline)
            )
        }
    }
}

@Composable
private fun TargetStep(
    draft: ReportDraft,
    error: String?,
    enabled: Boolean,
    onSelectType: (ReportTargetType) -> Unit,
    onChangeValue: (String) -> Unit
) {
    val target = draft.targetType
    Text("Loại đối tượng", style = MaterialTheme.typography.labelMedium, color = Water.Ink)
    WaterSegmented(
        options = ReportTargetType.entries.map { it.label },
        selected = target.ordinal,
        onSelect = { index ->
            if (enabled) onSelectType(ReportTargetType.entries[index])
        }
    )
    WaterFormField(
        label = target.fieldLabel,
        value = draft.targetValue,
        onValueChange = onChangeValue,
        placeholder = target.placeholder,
        error = error,
        maxLines = if (target == ReportTargetType.DOMAIN || target == ReportTargetType.SOCIAL_PROFILE) 2 else 1,
        enabled = enabled,
        keyboardOptions = keyboardForTarget(target)
    )
}

@Composable
private fun IncidentStep(
    draft: ReportDraft,
    incidentError: String?,
    descriptionError: String?,
    enabled: Boolean,
    onSelectIncident: (IncidentType) -> Unit,
    onChangeDescription: (String) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .selectableGroup(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text("Loại lừa đảo", style = MaterialTheme.typography.labelMedium, color = Water.Ink)
        IncidentType.entries.forEach { incident ->
            IncidentOptionRow(
                incident = incident,
                selected = draft.incident == incident,
                enabled = enabled,
                onSelect = { onSelectIncident(incident) }
            )
        }
        if (incidentError != null) {
            Text(
                incidentError,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
    }

    WaterFormField(
        label = "Diễn biến sự việc",
        value = draft.description,
        onValueChange = onChangeDescription,
        placeholder = "Bạn gặp đối tượng ở đâu, đã chuyển bao nhiêu, đối tượng nói gì…",
        hint = ReportForm.descriptionCounter(draft.description),
        error = descriptionError,
        minLines = 5,
        maxLines = 8,
        enabled = enabled,
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.Sentences,
            keyboardType = KeyboardType.Text
        )
    )
    if (descriptionError != null) {
        Text(
            ReportForm.descriptionCounter(draft.description),
            style = MaterialTheme.typography.labelSmall,
            color = Water.Ink2
        )
    }
}

@Composable
private fun IncidentOptionRow(
    incident: IncidentType,
    selected: Boolean,
    enabled: Boolean,
    onSelect: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(OptionShape)
            .background(if (selected) Water.Link.copy(alpha = 0.1f) else Water.Sheet.copy(alpha = 0.65f))
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                color = if (selected) Water.Link else Water.Hairline,
                shape = OptionShape
            )
            .selectable(
                selected = selected,
                enabled = enabled,
                role = Role.RadioButton,
                onClick = onSelect
            )
            .heightIn(min = 48.dp)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        RadioButton(
            selected = selected,
            onClick = null,
            enabled = enabled,
            colors = RadioButtonDefaults.colors(
                selectedColor = Water.Link,
                unselectedColor = Water.Ink2
            )
        )
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(incident.label, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
            Text(incident.hint, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        }
    }
}

@Composable
private fun EvidenceStep(
    draft: ReportDraft,
    evidenceError: String?,
    agreedError: String?,
    enabled: Boolean,
    onPickedEvidence: (PickedImage?) -> Unit,
    onEvidenceError: (String) -> Unit,
    onChangeAgreed: (Boolean) -> Unit
) {
    val pickImage = rememberImagePicker(
        onPicked = onPickedEvidence,
        onError = onEvidenceError
    )
    val evidence = draft.evidence
    val preview by produceState<ImageBitmap?>(initialValue = null, key1 = evidence) {
        value = if (evidence == null) {
            null
        } else {
            withContext(Dispatchers.Default) { decodeThumbnail(evidence.bytes) }
        }
    }

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "Ảnh biên lai chuyển khoản (bắt buộc, PNG hoặc JPG, tối đa 5 MB)",
            style = MaterialTheme.typography.labelMedium,
            color = Water.Ink
        )
        if (evidence == null) {
            WaterButton(
                text = "Chọn ảnh biên lai",
                onClick = pickImage,
                kind = WaterButtonKind.Soft,
                enabled = enabled,
                leading = WaterIcons.Image,
                modifier = Modifier.fillMaxWidth()
            )
        } else {
            preview?.let { bitmap ->
                Image(
                    bitmap = bitmap,
                    contentDescription = "Xem trước ảnh biên lai",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 200.dp)
                        .clip(OptionShape)
                        .background(Water.Sheet)
                        .border(1.dp, Water.Hairline, OptionShape)
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                WaterButton(
                    text = "Đổi ảnh",
                    onClick = pickImage,
                    kind = WaterButtonKind.Soft,
                    enabled = enabled,
                    leading = WaterIcons.Image,
                    modifier = Modifier.weight(1f)
                )
                WaterButton(
                    text = "Bỏ ảnh",
                    onClick = { onPickedEvidence(null) },
                    kind = WaterButtonKind.Soft,
                    enabled = enabled,
                    leading = WaterIcons.Close,
                    modifier = Modifier.weight(1f)
                )
            }
        }
        if (evidenceError != null) {
            Text(
                evidenceError,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
    }

    HorizontalDivider(color = Water.Hairline)

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Tóm tắt trước khi gửi", style = MaterialTheme.typography.labelMedium, color = Water.Ink)
        SummaryRow(
            label = "Đối tượng",
            value = ReportForm.formatSummaryTarget(draft.targetType, draft.targetValue)
        )
        SummaryRow(
            label = "Loại",
            value = draft.incident?.label ?: "Chưa chọn"
        )
    }

    HorizontalDivider(color = Water.Hairline)

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(OptionShape)
                .toggleable(
                    value = draft.agreed,
                    enabled = enabled,
                    role = Role.Checkbox,
                    onValueChange = onChangeAgreed
                )
                .heightIn(min = 48.dp)
                .padding(vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Checkbox(
                checked = draft.agreed,
                onCheckedChange = null,
                enabled = enabled,
                colors = CheckboxDefaults.colors(
                    checkedColor = Water.Link,
                    uncheckedColor = Water.Ink2,
                    checkmarkColor = Water.OnDark
                )
            )
            Text(
                "Tôi cam kết thông tin trên là đúng sự thật và chịu trách nhiệm nếu tố cáo sai.",
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Ink,
                modifier = Modifier.weight(1f)
            )
        }
        if (agreedError != null) {
            Text(
                agreedError,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
    }
}

@Composable
private fun SummaryRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) { },
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = Water.Ink2, modifier = Modifier.weight(0.34f))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = Water.Ink, modifier = Modifier.weight(0.66f))
    }
}

@Composable
private fun ReportDoneCard(receipt: ReportReceipt, onRestart: () -> Unit) {
    val clipboard = LocalClipboardManager.current
    var copied by remember(receipt.id) { mutableStateOf(false) }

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
                    "Đã nhận tố cáo",
                    style = MaterialTheme.typography.titleMedium,
                    color = Water.Ink,
                    modifier = Modifier.semantics { heading() }
                )
            }
            Text("Mã hồ sơ", style = MaterialTheme.typography.labelMedium, color = Water.Ink2)
            Text(receipt.id, style = MaterialTheme.typography.titleSmall, color = Water.Ink)
            Text(
                "Kiểm duyệt viên sẽ đối chiếu biên lai trước khi gắn nhãn cảnh báo.",
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Ink2
            )
        }
        WaterButton(
            text = "Sao chép mã hồ sơ",
            onClick = {
                clipboard.setText(AnnotatedString(receipt.id))
                copied = true
            },
            kind = WaterButtonKind.Soft,
            leading = WaterIcons.Paste,
            modifier = Modifier.fillMaxWidth()
        )
        if (copied) {
            Text(
                "Đã sao chép mã hồ sơ.",
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
        WaterButton(
            text = "Gửi tố cáo khác",
            onClick = onRestart,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

private fun keyboardForTarget(target: ReportTargetType): KeyboardOptions = when (target) {
    ReportTargetType.BANK_ACCOUNT -> KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next)
    ReportTargetType.PHONE_NUMBER -> KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Next)
    ReportTargetType.DOMAIN -> KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Next)
    ReportTargetType.SOCIAL_PROFILE -> KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Next)
}

private fun decodeThumbnail(bytes: ByteArray): ImageBitmap? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    val maxSide = maxOf(bounds.outWidth, bounds.outHeight)
    if (maxSide <= 0) return null
    var sample = 1
    while (maxSide / sample > PREVIEW_MAX_SIDE) sample *= 2
    val options = BitmapFactory.Options().apply { inSampleSize = sample }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)?.asImageBitmap()
}.getOrNull()
