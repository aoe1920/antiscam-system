package vn.edu.hcmus.smartguard.domain

import com.google.gson.Gson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.ExtractedEntitiesDto
import vn.edu.hcmus.smartguard.data.remote.PenaltyBreakdownDto
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

class ResultDetailTest {
    private fun dto(
        type: String = "content_text",
        value: String = "noi dung",
        level: String = "HIGH_RISK",
        penalties: PenaltyBreakdownDto? = null,
        whatIf: List<String?>? = null,
        entities: ExtractedEntitiesDto? = null
    ) = VerificationDto(
        entity_type = type,
        entity_value = value,
        credit_score = 35.0,
        risk_level = level,
        trigger_sos = false,
        graph_depth = 1,
        message = "ok",
        penalties = penalties,
        what_if_scenarios = whatIf,
        extracted_entities = entities
    )

    @Test
    fun penaltyRowsMatchWebOrderWeightsAndClampValues() {
        val detail = ResultDetail.from(
            dto(
                penalties = PenaltyBreakdownDto(
                    graph_penalty = 140.0,
                    psychology_penalty = 45.6,
                    community_penalty = -15.0,
                    image_penalty = Double.NaN
                )
            )
        )
        assertEquals(4, detail.penalties.size)
        assertEquals(PenaltyRow("Liên kết đồ thị", 0.4, 100), detail.penalties[0])
        assertEquals("0,4", detail.penalties[0].weightText)
        assertEquals(PenaltyRow("Kịch bản thao túng", 0.25, 46), detail.penalties[1])
        assertEquals("0,25", detail.penalties[1].weightText)
        assertEquals(PenaltyRow("Báo cáo cộng đồng", 0.2, 0), detail.penalties[2])
        assertEquals("0,2", detail.penalties[2].weightText)
        assertEquals(PenaltyRow("Ảnh trùng lặp", 0.15, 0), detail.penalties[3])
        assertEquals("0,15", detail.penalties[3].weightText)
        assertFalse(detail.isEmpty)
    }

    @Test
    fun allZeroOrMissingPenaltiesHideThePenaltyBlock() {
        val cases = listOf(
            null,
            PenaltyBreakdownDto(0.0, 0.0, 0.0, 0.0),
            PenaltyBreakdownDto(-5.0, null, Double.NEGATIVE_INFINITY, 0.0),
            PenaltyBreakdownDto(0.4, 0.0, 0.0, 0.0)
        )
        for (p in cases) {
            val detail = ResultDetail.from(dto(penalties = p))
            assertTrue("penalties=$p", detail.penalties.isEmpty())
            assertTrue("penalties=$p", detail.isEmpty)
        }
    }

    @Test
    fun whatIfScenariosAreCleanedWithPlainLanguage() {
        val detail = ResultDetail.from(
            dto(
                whatIf = listOf(
                    null,
                    "   ",
                    "ML: Giả danh công an (92%)",
                    "Tên miền nguy hiểm: vcb.top (FAKE_BANK)",
                    "Ảnh trùng lặp (Hamming distance: 3)",
                    "Thực thể 0900000001: Liên kết báo cáo (NEW_CODE)",
                    "ML: Giả danh công an (80%)"
                )
            )
        )
        assertEquals(
            listOf(
                "Giả danh công an",
                "Tên miền nguy hiểm: vcb.top (giả mạo ngân hàng hoặc ví điện tử)",
                "Ảnh trùng lặp",
                "0900000001: Liên kết báo cáo"
            ),
            detail.whatIf
        )
        assertFalse(detail.isEmpty)
    }

    @Test
    fun entitiesFormatPhonesAndOmitEmptyGroups() {
        val detail = ResultDetail.from(
            dto(
                entities = ExtractedEntitiesDto(
                    phone_numbers = listOf("0987654321", "+84 987 654 321", null, "  "),
                    bank_accounts = listOf("1029384756", " "),
                    urls = emptyList(),
                    social_profiles = listOf("fb.com/scam_page", null)
                )
            )
        )
        assertEquals(
            listOf(
                EntityGroup("Số điện thoại", listOf("0987 654 321")),
                EntityGroup("Số tài khoản", listOf("1029384756")),
                EntityGroup("Mạng xã hội", listOf("fb.com/scam_page"))
            ),
            detail.entities
        )
        assertEquals("Thuê bao di động Viettel", detail.phoneMeta?.kind)
    }

    @Test
    fun phoneLookupUsesEntityValueForPhoneMeta() {
        val detail = ResultDetail.from(dto(type = "phone_number", value = "02438251234", level = "SAFE"))
        assertEquals("Hà Nội", detail.phoneMeta?.origin)
        assertFalse(detail.isEmpty)
    }

    @Test
    fun unverifiedVerdictProducesEmptyDetail() {
        val detail = ResultDetail.from(
            dto(
                type = "phone_number",
                value = "0987654321",
                level = RiskPolicy.LEVEL_UNVERIFIED,
                penalties = PenaltyBreakdownDto(graph_penalty = 80.0),
                whatIf = listOf("Bước 1")
            )
        )
        assertTrue(detail.isEmpty)
        assertNull(detail.phoneMeta)
        assertTrue(detail.penalties.isEmpty())
        assertTrue(detail.whatIf.isEmpty())
    }

    @Test
    fun gsonMalformedAndPartialJsonNeverCrashes() {
        val json = """
            {
              "credit_score": 40.0,
              "risk_level": "HIGH_RISK",
              "penalties": {"graph_penalty": 70.0, "psychology_penalty": null},
              "what_if_scenarios": [null, "Bước 1: Đòi cọc (FAKE_BANK)"],
              "extracted_entities": {"phone_numbers": [null, "0901234567"], "urls": ["https://a.top"]}
            }
        """.trimIndent()
        val parsed = Gson().fromJson(json, VerificationDto::class.java)
        val detail = ResultDetail.from(parsed)
        assertEquals(4, detail.penalties.size)
        assertEquals(70, detail.penalties[0].score)
        assertEquals(0, detail.penalties[1].score)
        assertEquals(listOf("Bước 1: Đòi cọc (giả mạo ngân hàng hoặc ví điện tử)"), detail.whatIf)
        assertEquals(2, detail.entities.size)
        assertEquals("0901 234 567", detail.entities[0].values.single())
        assertNotNull(detail.phoneMeta)
        assertEquals("Thuê bao di động MobiFone", detail.phoneMeta?.kind)
    }
}
