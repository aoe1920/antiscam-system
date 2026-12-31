package vn.edu.hcmus.smartguard.data.remote

import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.domain.HistoryEntry
import vn.edu.hcmus.smartguard.domain.RiskTone

class SavedLookupTest {
    private fun entry(vararg fields: Pair<String, Any?>) = HistoryEntry.from(mapOf(*fields), ZoneId.of("Asia/Ho_Chi_Minh"))

    private val scam = entry(
        "entity_type" to "phone_number", "entity_value" to "0900000001", "credit_score" to 5.0, "risk_level" to "CRITICAL",
        "created_at" to "2026-12-26T03:12:45Z", "what_if_text" to "Bạn mất tiền cọc.\nHọ đòi thêm phí.",
        "penalty_breakdown" to mapOf("graph_penalty" to 90.0, "psychology_penalty" to 0.0, "community_penalty" to 40, "image_penalty" to null)
    )

    @Test
    fun aSavedCheckOpensWithWhatWasStored() {
        val outcome = SavedLookup.outcomeOf(scam)
        assertEquals("0900 000 001", outcome.subject)
        assertEquals("0900000001", outcome.entity)
        assertEquals(RiskTone.CRITICAL, outcome.risk.tone)
        assertEquals("5", outcome.risk.score)
        assertEquals(listOf(90, 0, 40, 0), outcome.detail.penalties.map { it.score })
        assertEquals(listOf("Bạn mất tiền cọc.", "Họ đòi thêm phí."), outcome.detail.whatIf)
        assertTrue(outcome.reason.startsWith("Lúc bạn kiểm tra, số này"))
        assertEquals("Kết quả lưu lúc 10:12 26/12, 5 trên 100 điểm. Muốn biết tình trạng mới nhất, hãy kiểm tra lại.", SavedLookup.noteOf(scam))
    }

    @Test
    fun nothingInASavedCheckAsksTheServerAgain() {
        val outcome = SavedLookup.outcomeOf(scam)
        assertNull(outcome.graphKey)
        assertNull(outcome.reportTarget)
    }

    @Test
    fun eachKindOfCheckExplainsItself() {
        val names = mapOf("phone_number" to "số này", "bank_account" to "tài khoản này", "vietqr" to "tài khoản này", "domain" to "đường dẫn này", "post_content" to "nội dung này")
        for ((type, name) in names) {
            val risky = SavedLookup.outcomeOf(entry("entity_type" to type, "entity_value" to "x", "risk_level" to "CRITICAL", "credit_score" to 5.0))
            assertTrue("$type ${risky.reason}", name in risky.reason)
            val clean = SavedLookup.outcomeOf(entry("entity_type" to type, "entity_value" to "x", "risk_level" to "SAFE", "credit_score" to 100.0))
            assertTrue("$type ${clean.reason}", clean.reason.startsWith("Chưa"))
        }
        val official = entry("entity_type" to "domain", "risk_level" to "SAFE", "credit_score" to 100.0, "is_whitelisted" to true)
        assertEquals("Thuộc danh sách chính thức đã xác minh.", SavedLookup.outcomeOf(official).reason)
    }

    @Test
    fun recordsWithMissingPartsStillOpen() {
        val broken = listOf(
            entry(),
            entry("entity_type" to 5, "entity_value" to null, "credit_score" to "x", "risk_level" to 1, "penalty_breakdown" to "x", "what_if_text" to 7),
            entry("entity_type" to "domain", "entity_value" to "https://a.vn", "penalty_breakdown" to mapOf("url_penalty" to 90.0), "what_if_text" to "")
        )
        for (record in broken) {
            val outcome = SavedLookup.outcomeOf(record)
            assertTrue(outcome.detail.penalties.isEmpty() && outcome.detail.whatIf.isEmpty())
            assertTrue(outcome.reason.isNotEmpty())
            assertEquals("Kết quả đã lưu. Muốn biết tình trạng mới nhất, hãy kiểm tra lại.", SavedLookup.noteOf(record))
        }
    }
}
