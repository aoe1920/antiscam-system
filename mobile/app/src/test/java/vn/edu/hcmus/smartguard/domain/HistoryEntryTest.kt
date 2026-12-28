package vn.edu.hcmus.smartguard.domain

import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HistoryEntryTest {
    private val vietnam = ZoneId.of("Asia/Ho_Chi_Minh")

    private fun entry(vararg fields: Pair<String, Any?>) = HistoryEntry.from(mapOf(*fields), vietnam)

    private val scam = entry(
        "entity_type" to "phone_number", "entity_value" to "0900000001", "credit_score" to 5.0,
        "risk_level" to "CRITICAL", "created_at" to "2026-12-26 03:12:45.123456+00"
    )

    @Test
    fun aRowShowsTypeValueLevelScoreAndLocalTime() {
        assertEquals("SĐT", scam.type)
        assertEquals("0900 000 001", scam.value)
        assertEquals("Nguy hiểm", scam.risk.label)
        assertEquals("5/100", scam.score)
        assertEquals("10:12 26/12", scam.time)
    }

    @Test
    fun linksAndQrCodesHaveTheirOwnLabels() {
        assertEquals("QR", entry("entity_type" to "vietqr", "entity_value" to "1903812940").type)
        assertEquals("Link", entry("entity_type" to "domain", "entity_value" to "https://vietcombank-xacthuc.top/").type)
        val official = entry("entity_type" to "domain", "credit_score" to 100.0, "risk_level" to "SAFE", "is_whitelisted" to true)
        assertEquals("100/100", official.score)
    }

    @Test
    fun everyServerTimeFormatIsRead() {
        val same = listOf(
            "2026-12-26T03:12:45Z", "2026-12-26T03:12:45.5+00:00", "2026-12-26 03:12:45+0000", "2026-12-26 03:12:45", "2026-12-26T10:12:45+07:00"
        )
        for (raw in same) assertEquals("raw=$raw", "10:12 26/12", entry("created_at" to raw).time)
        for (raw in listOf("", "hôm qua", "2026-13-45T99:99:99Z", null, 5)) assertNull("raw=$raw", entry("created_at" to raw).time)
    }

    @Test
    fun cleanResultsSayUnknownInsteadOfAPerfectScore() {
        val clean = entry("entity_type" to "bank_account", "entity_value" to "123456789", "credit_score" to 100.0, "risk_level" to "SAFE")
        assertEquals("Chưa rõ", clean.score)
        assertEquals("STK", clean.type)
    }

    @Test
    fun brokenRecordsDoNotCrash() {
        for (broken in listOf(entry(), entry("entity_type" to 5, "entity_value" to null, "credit_score" to "x", "risk_level" to 1))) {
            assertEquals("Khác", broken.type)
            assertEquals("–", broken.value)
            assertEquals("Chưa rõ", broken.score)
        }
    }

    @Test
    fun searchIgnoresAccentsAndSpacing() {
        for (query in listOf("", " ", "0900000001", "0900 000", "nguy hiem", "Nguy Hiểm", "sdt", "000001")) {
            assertTrue("query=$query", scam.matches(query))
        }
        for (query in listOf("an toan", "0911", "stk", "nguy cơ")) assertFalse("query=$query", scam.matches(query))
    }
}
