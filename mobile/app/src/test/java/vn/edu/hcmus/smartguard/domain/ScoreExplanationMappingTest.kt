package vn.edu.hcmus.smartguard.domain

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.GraphPathDto
import vn.edu.hcmus.smartguard.data.remote.GraphPathEdgeDto
import vn.edu.hcmus.smartguard.data.remote.GraphPathNodeDto
import vn.edu.hcmus.smartguard.data.remote.ScoreAdjustmentDto
import vn.edu.hcmus.smartguard.data.remote.ScoreComponentDto
import vn.edu.hcmus.smartguard.data.remote.ScoreExplanationDto
import vn.edu.hcmus.smartguard.data.remote.ScoringApi
import vn.edu.hcmus.smartguard.data.remote.ScoringConfig
import vn.edu.hcmus.smartguard.data.remote.ScoringConfigDto
import vn.edu.hcmus.smartguard.data.remote.ScoringConfigStore
import vn.edu.hcmus.smartguard.data.remote.ScoringThresholdsDto
import vn.edu.hcmus.smartguard.data.remote.ScoringWeightsDto
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

class ScoreExplanationMappingTest {
    @Test
    fun scoringConfigParsesServerValuesAndFallsBackOnError() = runBlocking {
        val loaded = ScoringConfigStore.refresh(object : ScoringApi {
            override suspend fun getConfig() = ApiEnvelope(
                true,
                ScoringConfigDto(
                    weights = ScoringWeightsDto(0.5, 0.2, 0.2, 0.1),
                    thresholds = ScoringThresholdsDto(85.0, 55.0, 30.0)
                ),
                null
            )
        })
        assertEquals(0.5, loaded.graphWeight, 0.001)
        assertEquals(85.0, loaded.safeThreshold, 0.001)

        val kept = ScoringConfigStore.refresh(object : ScoringApi {
            override suspend fun getConfig(): ApiEnvelope<ScoringConfigDto> = throw RuntimeException("offline")
        })
        assertEquals(0.5, kept.graphWeight, 0.001)
        assertEquals(0.4, ScoringConfig.fromDto(null).graphWeight, 0.001)
    }

    @Test
    fun keepsServerExplanationNumbersLabelsAndGraphPathWithoutRemultiplying() {
        val verdict = VerificationDto(
            entity_type = "bank_account",
            entity_value = "190000000702",
            credit_score = 56.0,
            risk_level = "CRITICAL",
            trigger_sos = true,
            graph_depth = 2,
            message = "bad",
            what_if_scenarios = listOf("Bước 1: Gọi hù dọa", "Bước 2: Đòi chuyển tiền", "Bước 3: Chặn số"),
            score_explanation = ScoreExplanationDto(
                base_score = 100.0,
                components = listOf(
                    ScoreComponentDto(
                        key = "graph",
                        label = "Liên kết đồ thị",
                        penalty = 80.0,
                        weight = 0.4,
                        deduction = 32.0,
                        evidence = listOf("Cách tố cáo đã duyệt 2 bước")
                    )
                ),
                adjustments = listOf(
                    ScoreAdjustmentDto(
                        code = "LINKED_TO_REPORT",
                        label = "Chỉ cách tố cáo đã duyệt 2 bước nên luôn xếp mức Nguy hiểm",
                        deduction = 0.0,
                        risk_level = "CRITICAL"
                    )
                ),
                final_score = 56.0,
                risk_level = "CRITICAL"
            ),
            graph_path = GraphPathDto(
                steps = 2,
                nodes = listOf(
                    GraphPathNodeDto("n0", "bank_account", "190000000702", null, null),
                    GraphPathNodeDto("n1", "phone_number", "0900000701", null, null),
                    GraphPathNodeDto("n2", "report", "Tố cáo đã duyệt", "DEPOSIT_SCAM", "Lừa cọc")
                ),
                edges = listOf(
                    GraphPathEdgeDto("n0", "n1", "Chung thông tin liên hệ"),
                    GraphPathEdgeDto("n1", "n2", "Bị nêu trong tố cáo")
                )
            ),
            graph_note = "Chưa xem được đồ thị do Neo4j tạm ngắt."
        )

        val detail = ResultDetail.from(verdict)
        assertTrue(detail.penalties.isEmpty())
        val exp = detail.explanation
        assertNotNull(exp)
        assertEquals("56", exp!!.finalScoreText)
        assertEquals("32", exp.components.first().deductionText)
        assertEquals("0,4", exp.components.first().weightText)
        assertEquals("Liên kết đồ thị", exp.components.first().label)
        assertEquals(1, exp.adjustments.size)

        val path = detail.graphPath
        assertNotNull(path)
        assertEquals(2, path!!.steps)
        assertEquals(3, path.chain.size)
        assertEquals("Chung thông tin liên hệ", path.chain[0].edgeLabelToNext)
        assertEquals("Lừa cọc", path.chain[2].incidentLabel)
        assertEquals("Chưa xem được đồ thị do Neo4j tạm ngắt.", detail.graphNote)
        assertEquals(3, detail.whatIf.size)
    }
}
