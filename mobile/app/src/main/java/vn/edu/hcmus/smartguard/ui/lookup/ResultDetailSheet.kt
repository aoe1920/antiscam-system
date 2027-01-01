package vn.edu.hcmus.smartguard.ui.lookup

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import vn.edu.hcmus.smartguard.data.remote.LookupOutcome
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import vn.edu.hcmus.smartguard.domain.GraphPathView
import vn.edu.hcmus.smartguard.domain.PenaltyRow
import vn.edu.hcmus.smartguard.domain.PhoneMeta
import vn.edu.hcmus.smartguard.domain.ResultReason
import vn.edu.hcmus.smartguard.domain.ScoreExplanation
import vn.edu.hcmus.smartguard.ui.home.bar
import vn.edu.hcmus.smartguard.ui.theme.DetailStyle
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

private val SectionStyle = TinyStyle.copy(fontWeight = FontWeight.SemiBold, lineHeight = 16.sp, letterSpacing = 0.12.em)
private val AdvisoryStyle = TinyStyle.copy(lineHeight = 19.5.sp)
private val ReasonStyle = DetailStyle.copy(fontSize = 15.sp, lineHeight = 24.4.sp)

@Composable
fun ResultDetailSheet(
    outcome: LookupOutcome,
    onClose: () -> Unit,
    savedNote: String? = null,
    graph: @Composable () -> Unit
) {
    val detail = outcome.detail
    val barColor = outcome.risk.tone.bar()
    WaterSheet(
        title = outcome.risk.label,
        onClose = onClose,
        subtitle = outcome.subject.takeIf { it.isNotBlank() },
        gap = 24.dp
    ) {
        savedNote?.let { Text(it, style = DetailStyle, color = Water.Ink2) }
        if (outcome.reason.isNotBlank() && outcome.reason != ResultReason.TACTICS) {
            Text(outcome.reason, style = ReasonStyle, color = Water.Ink)
        }

        detail.phoneMeta?.let { meta ->
            DetailSection("Nhận diện đầu số & vùng") {
                PhoneMetaBlock(meta)
            }
        }

        if (outcome.facts.isNotEmpty()) {
            DetailSection("Thông tin trong mã QR") {
                outcome.facts.forEach { (label, value) ->
                    KeyValueRow(label, value)
                }
            }
        }

        detail.explanation?.let { explanation ->
            DetailSection("Giải thích điểm (${explanation.finalScoreText}/100)") {
                ScoreExplanationBlock(explanation, barColor)
            }
        }

        if (detail.explanation == null && detail.penalties.isNotEmpty()) {
            DetailSection("Điểm trừ theo từng nguồn") {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    detail.penalties.forEach { row ->
                        PenaltyBarRow(row, barColor)
                    }
                }
            }
        }

        detail.graphPath?.let { path ->
            DetailSection("Đường đi liên kết (${path.steps} bước)") {
                GraphPathBlock(path)
            }
        }

        detail.graphNote?.let { note ->
            DetailSection("Lưu ý về đồ thị liên kết") {
                Text(note, style = DetailStyle, color = Water.Ink2)
            }
        }

        if (outcome.tactics.isNotEmpty()) {
            DetailSection("Dấu hiệu thao túng tâm lý") {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    outcome.tactics.forEach { tactic ->
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.semantics(mergeDescendants = true) { }
                        ) {
                            Text("•", style = DetailStyle, color = Water.Ink2)
                            Text(tactic, style = DetailStyle, color = Water.Ink, modifier = Modifier.weight(1f))
                        }
                    }
                }
            }
        }

        if (detail.whatIf.isNotEmpty()) {
            DetailSection("Nếu bạn làm theo, chuyện có thể diễn ra") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    detail.whatIf.forEachIndexed { index, step ->
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.semantics(mergeDescendants = true) { }
                        ) {
                            Text("${index + 1}.", style = MaterialTheme.typography.labelMedium, color = Water.Ink2)
                            Text(step, style = DetailStyle, color = Water.Ink, modifier = Modifier.weight(1f))
                        }
                    }
                }
            }
        }

        if (detail.entities.isNotEmpty()) {
            DetailSection("Thông tin tìm thấy trong nội dung") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    detail.entities.forEach { group ->
                        Column(
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                            modifier = Modifier.semantics(mergeDescendants = true) { }
                        ) {
                            Text(group.label, style = MaterialTheme.typography.labelMedium, color = Water.Ink2)
                            Text(group.values.joinToString(", "), style = DetailStyle, color = Water.Ink)
                        }
                    }
                }
            }
        }

        if (outcome.graphKey != null) {
            DetailSection("Liên kết với thực thể khác") {
                graph()
            }
        }
    }
}

@Composable
private fun DetailSection(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
            title.uppercase(),
            style = SectionStyle,
            color = Water.Ink2,
            modifier = Modifier.semantics { heading() }
        )
        content()
    }
}

@Composable
private fun PhoneMetaBlock(meta: PhoneMeta) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        KeyValueRow("Định dạng", meta.formatted)
        KeyValueRow("Loại thuê bao", meta.kind)
        KeyValueRow("Khu vực / Đầu số", meta.origin)
        meta.advisory?.let {
            Text(it, style = AdvisoryStyle, color = Water.Ink2, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

@Composable
private fun KeyValueRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) { },
        horizontalArrangement = Arrangement.spacedBy(15.dp)
    ) {
        Text(label, style = DetailStyle, color = Water.Ink2, modifier = Modifier.width(109.dp))
        Text(value, style = DetailStyle, color = Water.Ink, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun ScoreExplanationBlock(explanation: ScoreExplanation, barColor: Color) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
            "Điểm gốc: ${explanation.baseScoreText}",
            style = MaterialTheme.typography.labelMedium,
            color = Water.Ink2
        )
        explanation.components.forEach { comp ->
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Water.Now.row)
                    .border(1.dp, Water.Now.rowEdge, RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "${comp.label} (×${comp.weightText})",
                        style = DetailStyle,
                        fontWeight = FontWeight.SemiBold,
                        color = Water.Ink,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        "-${comp.deductionText}",
                        style = DetailStyle,
                        fontWeight = FontWeight.Bold,
                        color = if (comp.deduction > 0.0) barColor else Water.Ink2
                    )
                }
                Text(
                    "Điểm phạt: ${comp.penaltyText}/100",
                    style = AdvisoryStyle,
                    color = Water.Ink2
                )
                comp.evidence.forEach { ev ->
                    Text("• $ev", style = AdvisoryStyle, color = Water.Ink)
                }
            }
        }
        explanation.adjustments.forEach { adj ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Water.Now.row)
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(adj.label, style = AdvisoryStyle, color = Water.Ink, modifier = Modifier.weight(1f))
                if (adj.deduction > 0.0) {
                    Text("-${adj.deductionText}", style = DetailStyle, fontWeight = FontWeight.Bold, color = barColor)
                }
            }
        }
        Text(
            "Điểm cuối cùng: ${explanation.finalScoreText}/100",
            style = DetailStyle,
            fontWeight = FontWeight.Bold,
            color = Water.Ink
        )
    }
}

@Composable
private fun GraphPathBlock(path: GraphPathView) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        path.chain.forEach { step ->
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Water.Now.row)
                    .border(1.dp, Water.Now.rowEdge, RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(step.nodeType, style = AdvisoryStyle, fontWeight = FontWeight.SemiBold, color = Water.Ink2)
                Text(step.nodeLabel, style = DetailStyle, fontWeight = FontWeight.Medium, color = Water.Ink)
                step.incidentLabel?.let {
                    Text(it, style = AdvisoryStyle, color = Water.Danger)
                }
            }
            step.edgeLabelToNext?.let { edge ->
                Text(
                    "↓ $edge",
                    style = AdvisoryStyle,
                    color = Water.Ink2,
                    modifier = Modifier.padding(start = 10.dp)
                )
            }
        }
    }
}

@Composable
private fun PenaltyBarRow(row: PenaltyRow, barColor: Color) {
    val description = "${row.label}, trọng số ${row.weightText}, điểm trừ ${row.score} trên 100"
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = description },
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                buildAnnotatedString {
                    append(row.label)
                    withStyle(SpanStyle(color = Water.Ink2)) {
                        append(" · trọng số ${row.weightText}")
                    }
                },
                style = DetailStyle,
                color = Water.Ink,
                modifier = Modifier.weight(1f)
            )
            Text("${row.score}", style = DetailStyle, fontWeight = FontWeight.Bold, color = Water.Ink)
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(CircleShape)
                .background(Color(0x1AFFFFFF))
        ) {
            if (row.score > 0) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(row.score / 100f)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .background(barColor)
                )
            }
        }
    }
}
