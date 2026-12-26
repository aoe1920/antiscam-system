package vn.edu.hcmus.smartguard.domain

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.roundToInt
import vn.edu.hcmus.smartguard.data.remote.ExtractedEntitiesDto
import vn.edu.hcmus.smartguard.data.remote.PenaltyBreakdownDto
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

data class PenaltyRow(
    val label: String,
    val weight: Double,
    val score: Int
) {
    val weightText: String
        get() = DecimalFormat("0.##", DecimalFormatSymbols(Locale.US).apply { decimalSeparator = ',' }).format(weight)
}

data class EntityGroup(
    val label: String,
    val values: List<String>
)

data class ResultDetail(
    val penalties: List<PenaltyRow> = emptyList(),
    val whatIf: List<String> = emptyList(),
    val entities: List<EntityGroup> = emptyList(),
    val phoneMeta: PhoneMeta? = null
) {
    val isEmpty: Boolean
        get() = penalties.isEmpty() && whatIf.isEmpty() && entities.isEmpty() && phoneMeta == null

    companion object {
        fun from(verdict: VerificationDto): ResultDetail {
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
            return ResultDetail(
                penalties = buildPenalties(verdict.penalties),
                whatIf = verdict.what_if_scenarios.orEmpty()
                    .mapNotNull { it }
                    .map(PlainLanguage::clean)
                    .filter { it.isNotEmpty() }
                    .distinct(),
                entities = buildEntities(extracted, rawPhones),
                phoneMeta = phoneMeta
            )
        }

        private fun buildPenalties(penalties: PenaltyBreakdownDto?): List<PenaltyRow> {
            if (penalties == null) return emptyList()
            val rows = listOf(
                PenaltyRow("Liên kết đồ thị", 0.4, clampPenalty(penalties.graph_penalty)),
                PenaltyRow("Kịch bản thao túng", 0.25, clampPenalty(penalties.psychology_penalty)),
                PenaltyRow("Báo cáo cộng đồng", 0.2, clampPenalty(penalties.community_penalty)),
                PenaltyRow("Ảnh trùng lặp", 0.15, clampPenalty(penalties.image_penalty))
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
