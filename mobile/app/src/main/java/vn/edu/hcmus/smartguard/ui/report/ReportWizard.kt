package vn.edu.hcmus.smartguard.ui.report

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.VietnamPlaces
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.domain.IncidentType
import vn.edu.hcmus.smartguard.domain.ReportDraft
import vn.edu.hcmus.smartguard.domain.ReportField
import vn.edu.hcmus.smartguard.domain.ReportForm
import vn.edu.hcmus.smartguard.domain.ReportTargetType
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.CardHeading
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterOptionRow
import vn.edu.hcmus.smartguard.ui.water.WaterPickButton
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented
import vn.edu.hcmus.smartguard.ui.water.primaryFill
import vn.edu.hcmus.smartguard.ui.water.rememberImagePicker
import vn.edu.hcmus.smartguard.ui.water.tightRoom

private val OptionShape = RoundedCornerShape(20.dp)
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

    FrostCard(title = null, gap = 16.dp) {
        StepPills(currentStep = step)
        CardHeading("Bước ${step + 1}/3: $stepTitle")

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
                locationLabel = controller.reportLocationLabel,
                enabled = !busy,
                onSelectIncident = controller::selectIncident,
                onChangeDescription = controller::setDescription,
                onSelectLocation = controller::setReportLocation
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

        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            if (step > 0) {
                WaterButton(
                    text = "Quay lại",
                    onClick = {
                        focusManager.clearFocus()
                        controller.previousReportStep()
                    },
                    kind = WaterButtonKind.Soft,
                    enabled = !busy,
                    leading = WaterIcons.Back
                )
            }
            Spacer(Modifier.weight(1f))
            if (step < 2) {
                WaterButton(
                    text = "Tiếp tục",
                    onClick = {
                        focusManager.clearFocus()
                        controller.nextReportStep()
                    },
                    enabled = !busy,
                    trailing = WaterIcons.Forward
                )
            } else {
                WaterButton(
                    text = if (busy) "Đang gửi…" else "Gửi tố cáo",
                    onClick = {
                        focusManager.clearFocus()
                        controller.submitReport()
                    },
                    enabled = !busy
                )
            }
        }
    }
}

@Composable
private fun StepPills(currentStep: Int) {
    val tight = tightRoom()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .clearAndSetSemantics { },
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        ReportForm.STEP_TITLES.forEachIndexed { index, title ->
            val now = index == currentStep
            val wide = now && tight
            val skin = when {
                !now -> Modifier.background(Water.Now.step)
                Water.Dark -> Modifier.background(Water.Now.rowOn).border(1.5.dp, Color(0x38EFB574), CircleShape)
                else -> Modifier.primaryFill(CircleShape)
            }
            Row(
                modifier = Modifier
                    .weight(if (wide) 1.4f else 1f)
                    .fillMaxHeight()
                    .clip(CircleShape)
                    .then(skin)
                    .padding(horizontal = if (wide) 8.dp else 10.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(if (wide) 6.dp else 8.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier.size(22.dp).clip(CircleShape).background(Color(0xBFFFFFFF)),
                    contentAlignment = Alignment.Center
                ) {
                    Text("${index + 1}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = Color(0xFF1D2536))
                }
                if (now) {
                    Text(title, style = MaterialTheme.typography.labelMedium, color = Color(0xFFF2F6FF), modifier = Modifier.weight(1f, fill = false))
                }
            }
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun IncidentStep(
    draft: ReportDraft,
    incidentError: String?,
    descriptionError: String?,
    locationLabel: String?,
    enabled: Boolean,
    onSelectIncident: (IncidentType) -> Unit,
    onChangeDescription: (String) -> Unit,
    onSelectLocation: (LatLng?, String?) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .selectableGroup(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text("Loại lừa đảo", style = MaterialTheme.typography.labelMedium, color = Water.Ink)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            IncidentType.entries.forEach { incident ->
                WaterOptionRow(
                    label = incident.label,
                    detail = incident.hint,
                    selected = draft.incident == incident,
                    enabled = enabled,
                    onSelect = { onSelectIncident(incident) }
                )
            }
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

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Nơi xảy ra (không bắt buộc)", style = MaterialTheme.typography.labelMedium, color = Water.Ink)
        Text(
            locationLabel?.let { "Đã chọn: $it" } ?: "Chưa chọn. Ứng dụng không tự lấy GPS khi bạn chưa bấm chọn.",
            style = MaterialTheme.typography.labelSmall,
            color = Water.Ink2
        )
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            VietnamPlaces.COMMON.forEach { place ->
                val selected = locationLabel == place.label
                WaterPickButton(
                    if (selected) "✓ ${place.label}" else place.label,
                    onClick = {
                        if (selected) onSelectLocation(null, null) else onSelectLocation(place.coords, place.label)
                    },
                    enabled = enabled
                )
            }
            if (locationLabel != null) {
                WaterPickButton("Bỏ vị trí", onClick = { onSelectLocation(null, null) }, enabled = enabled)
            }
        }
    }
}

@Composable
private fun CheckMark(checked: Boolean) {
    val shape = RoundedCornerShape(3.dp)
    Box(
        modifier = Modifier
            .padding(top = 4.dp)
            .size(14.dp)
            .background(if (checked) Water.Link else if (Water.Dark) Color.Transparent else Color.White, shape)
            .border(1.dp, if (checked) Water.Link else Water.Ink2, shape),
        contentAlignment = Alignment.Center
    ) {
        if (checked) Icon(WaterIcons.Check, contentDescription = null, tint = Water.Now.primaryInk, modifier = Modifier.size(11.dp))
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
            WaterPickButton("Chọn ảnh biên lai", onClick = pickImage, enabled = enabled)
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
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                WaterPickButton("Đổi ảnh", onClick = pickImage, enabled = enabled)
                WaterPickButton("Bỏ ảnh", onClick = { onPickedEvidence(null) }, enabled = enabled)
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

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(OptionShape)
            .background(Water.Now.step)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SummaryRow(
            label = "Đối tượng",
            value = ReportForm.formatSummaryTarget(draft.targetType, draft.targetValue)
        )
        SummaryRow(
            label = "Loại",
            value = draft.incident?.label ?: "Chưa chọn"
        )
    }

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(6.dp))
                .toggleable(
                    value = draft.agreed,
                    enabled = enabled,
                    role = Role.Checkbox,
                    onValueChange = onChangeAgreed
                )
                .padding(vertical = 3.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            CheckMark(draft.agreed)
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
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = Water.Ink2, modifier = Modifier.width(68.dp))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = Water.Ink, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun ReportDoneCard(receipt: ReportReceipt, onRestart: () -> Unit) {
    val clipboard = LocalClipboardManager.current
    var copied by remember(receipt.id) { mutableStateOf(false) }

    DoneCard(
        title = "Đã nhận tố cáo",
        body = {
            append("Mã hồ sơ ")
            withStyle(CodeStyle) { append(receipt.id) }
            append(". Kiểm duyệt viên sẽ đối chiếu biên lai trước khi gắn nhãn cảnh báo.")
        },
        showIcon = true
    ) {
        WaterPickButton(
            if (copied) "Đã sao chép mã hồ sơ" else "Sao chép mã hồ sơ",
            onClick = {
                clipboard.setText(AnnotatedString(receipt.id))
                copied = true
            }
        )
        WaterButton(text = "Gửi tố cáo khác", onClick = onRestart)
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
