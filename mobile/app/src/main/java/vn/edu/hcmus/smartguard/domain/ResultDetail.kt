package vn.edu.hcmus.smartguard.domain

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.roundToInt
import vn.edu.hcmus.smartguard.data.remote.ExtractedEntitiesDto
import vn.edu.hcmus.smartguard.data.remote.GraphPathDto
import vn.edu.hcmus.smartguard.data.remote.PenaltyBreakdownDto
import vn.edu.hcmus.smartguard.data.remote.ScoreExplanationDto
import vn.edu.hcmus.smartguard.data.remote.ScoringConfig
import vn.edu.hcmus.smartguard.data.remote.ScoringConfigStore
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

data class PenaltyRow(
    val label: String,
    val weight: Double,
    val score: Int
) {
    val weightText: String
        get() = DecimalFormat("0.##", DecimalFormatSymbols(Locale.US).apply { decimalSeparator = ',' }).format(weight)
}

data class ExplanationComponent(
    val key: String,
    val label: String,
    val penalty: Double,
    val weight: Double,
    val deduction: Double,
    val evidence: List<String>
) {
    val weightText: String
        get() = formatNumber(weight)
    val penaltyText: String
        get() = formatNumber(penalty)
    val deductionText: String
        get() = formatNumber(deduction)
}

data class ExplanationAdjustment(
    val code: String,
    val label: String,
    val deduction: Double,
    val riskLevel: String?
) {
    val deductionText: String
        get() = formatNumber(deduction)
}

data class ScoreExplanation(
    val baseScore: Double,
    val components: List<ExplanationComponent>,
    val adjustments: List<ExplanationAdjustment>,
    val finalScore: Double,
    val riskLevel: String?
) {
    val baseScoreText: String get() = formatNumber(baseScore)
    val finalScoreText: String get() = formatNumber(finalScore)
}

data class GraphPathStep(
    val nodeLabel: String,
    val nodeType: String,
    val incidentLabel: String?,
    val edgeLabelToNext: String?
)

data class GraphPathView(
    val steps: Int,
    val chain: List<GraphPathStep>
)

data class EntityGroup(
    val label: String,
    val values: List<String>
)

data class ResultDetail(
    val penalties: List<PenaltyRow> = emptyList(),
    val whatIf: List<String> = emptyList(),
    val entities: List<EntityGroup> = emptyList(),
    val phoneMeta: PhoneMeta? = null,
    val explanation: ScoreExplanation? = null,
    val graphPath: GraphPathView? = null,
    val graphNote: String? = null
) {
    val isEmpty: Boolean
        get() = penalties.isEmpty() && whatIf.isEmpty() && entities.isEmpty() &&
            phoneMeta == null && explanation == null && graphPath == null && graphNote == null

    companion object {
        fun from(verdict: VerificationDto, config: ScoringConfig = ScoringConfigStore.current): ResultDetail {
            val riskLevel: String? = verdict.risk_level
            if (RiskPolicy.isUnverified(riskLevel)) return ResultDetail()
            val entityType: String? = verdict.entity_type
            val entityValue: String? = verdict.entity_value
            val extracted = verdict.extracted_entities
            val rawPhones = cleanValues(extracted?.phone_numbers)
            val phoneMeta = if (entityType == "phone_number" && !entityValue.isNullOrBlank()) {
                PhoneMeta.describe(entityValue)
            } else {
                rawPhones.firstNotNullOfOrNull(PhoneMeta::describe)
            }
            val explanation = parseExplanation(verdict.score_explanation)
            val graphPath = parseGraphPath(verdict.graph_path)
            val graphNote = verdict.graph_note?.trim()?.takeIf { it.isNotEmpty() }
            return ResultDetail(
                penalties = if (explanation != null) emptyList() else buildPenalties(verdict.penalties, config),
                whatIf = verdict.what_if_scenarios.orEmpty()
                    .mapNotNull { it }
                    .map(PlainLanguage::clean)
                    .filter { it.isNotEmpty() }
                    .distinct(),
                entities = buildEntities(extracted, rawPhones),
                phoneMeta = phoneMeta,
                explanation = explanation,
                graphPath = graphPath,
                graphNote = graphNote
            )
        }

        private fun parseExplanation(dto: ScoreExplanationDto?): ScoreExplanation? {
            if (dto == null) return null
            val components = dto.components.orEmpty().mapNotNull { c ->
                val label = c?.label?.trim()?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                ExplanationComponent(
                    key = c.key.orEmpty(),
                    label = label,
                    penalty = c.penalty?.takeIf { it.isFinite() } ?: 0.0,
                    weight = c.weight?.takeIf { it.isFinite() } ?: 0.0,
                    deduction = c.deduction?.takeIf { it.isFinite() } ?: 0.0,
                    evidence = cleanValues(c.evidence)
                )
            }
            val adjustments = dto.adjustments.orEmpty().mapNotNull { a ->
                val label = a?.label?.trim()?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                ExplanationAdjustment(
                    code = a.code.orEmpty(),
                    label = label,
                    deduction = a.deduction?.takeIf { it.isFinite() } ?: 0.0,
                    riskLevel = a.risk_level
                )
            }
            if (components.isEmpty() && adjustments.isEmpty()) return null
            return ScoreExplanation(
                baseScore = dto.base_score?.takeIf { it.isFinite() } ?: 100.0,
                components = components,
                adjustments = adjustments,
                finalScore = dto.final_score?.takeIf { it.isFinite() } ?: 0.0,
                riskLevel = dto.risk_level
            )
        }

        private fun parseGraphPath(dto: GraphPathDto?): GraphPathView? {
            if (dto == null) return null
            val nodes = dto.nodes.orEmpty().filterNotNull()
            if (nodes.isEmpty()) return null
            val edgeBySource = dto.edges.orEmpty().filterNotNull()
                .mapNotNull { edge ->
                    val src = edge.source ?: return@mapNotNull null
                    val lbl = edge.label?.trim()?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                    src to lbl
                }.toMap()
            val chain = nodes.map { node ->
                val id = node.id.orEmpty()
                GraphPathStep(
                    nodeLabel = node.label?.trim().orEmpty().ifEmpty { nodeTypeLabel(node.type) },
                    nodeType = nodeTypeLabel(node.type),
                    incidentLabel = node.incident_label?.trim()?.takeIf { it.isNotEmpty() },
                    edgeLabelToNext = edgeBySource[id]
                )
            }
            val steps = dto.steps ?: (chain.size - 1).coerceAtLeast(0)
            return GraphPathView(steps = steps, chain = chain)
        }

        private fun nodeTypeLabel(type: String?): String = when (type) {
            "phone_number" -> "SĐT"
            "bank_account" -> "STK"
            "domain" -> "Đường dẫn"
            "social_profile" -> "Mạng xã hội"
            "image" -> "Ảnh"
            "report" -> "Tố cáo"
            else -> "Thực thể"
        }

        private fun buildPenalties(penalties: PenaltyBreakdownDto?, config: ScoringConfig): List<PenaltyRow> {
            if (penalties == null) return emptyList()
            val rows = listOf(
                PenaltyRow("Liên kết đồ thị", config.graphWeight, clampPenalty(penalties.graph_penalty)),
                PenaltyRow("Kịch bản thao túng", config.psychologyWeight, clampPenalty(penalties.psychology_penalty)),
                PenaltyRow("Báo cáo cộng đồng", config.communityWeight, clampPenalty(penalties.community_penalty)),
                PenaltyRow("Ảnh trùng lặp", config.imageWeight, clampPenalty(penalties.image_penalty))
            )
            return if (rows.all { it.score == 0 }) emptyList() else rows
        }

        private fun clampPenalty(raw: Double?): Int {
            if (raw == null || !raw.isFinite()) return 0
            return raw.coerceIn(0.0, 100.0).roundToInt()
        }

        private fun buildEntities(extracted: ExtractedEntitiesDto?, rawPhones: List<String>): List<EntityGroup> {
            if (extracted == null) return emptyList()
            return listOf(
                EntityGroup("Số điện thoại", rawPhones.map(PhoneFormat::format).distinct()),
                EntityGroup("Số tài khoản", cleanValues(extracted.bank_accounts)),
                EntityGroup("Đường dẫn", cleanValues(extracted.urls)),
                EntityGroup("Mạng xã hội", cleanValues(extracted.social_profiles))
            ).filter { it.values.isNotEmpty() }
        }

        private fun cleanValues(items: List<String?>?): List<String> =
            items.orEmpty().mapNotNull { it?.trim()?.takeIf(String::isNotEmpty) }.distinct()
    }
}

private fun formatNumber(value: Double): String =
    DecimalFormat("0.##", DecimalFormatSymbols(Locale.US).apply { decimalSeparator = ',' }).format(value)
