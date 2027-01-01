package vn.edu.hcmus.smartguard.data.local

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import vn.edu.hcmus.smartguard.domain.RiskPolicy

class LocalOfflineBlacklistBoundaryTest {
    @Before
    @After
    fun reset() = LocalOfflineBlacklist.setNumbers(emptyList())

    private fun listed(number: String) = LocalOfflineBlacklist.checkOffline(number).risk_level == "CRITICAL"

    @Test
    fun listedAndUnlistedVerdictsCarryConsistentFields() {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001"))
        val hit = LocalOfflineBlacklist.checkOffline("+84 900 000 001")
        assertEquals("0900000001", hit.entity_value)
        assertEquals("phone_number", hit.entity_type)
        assertEquals(10.0, hit.credit_score, 1e-9)
        assertEquals(1, hit.graph_depth)
        assertTrue(hit.message.startsWith("Cảnh báo từ danh sách đen"))
        assertTrue(hit.trigger_sos)
        assertEquals("CRITICAL", RiskPolicy.levelForScore(hit.credit_score))
        assertTrue(RiskPolicy.isDangerous(hit.risk_level, hit.credit_score, hit.trigger_sos))
        val miss = LocalOfflineBlacklist.checkOffline("0900000002")
        assertEquals("0900000002", miss.entity_value)
        assertEquals("phone_number", miss.entity_type)
        assertEquals(50.0, miss.credit_score, 1e-9)
        assertEquals(0, miss.graph_depth)
        assertTrue(miss.message.startsWith("Chưa xác thực do thiết bị đang ngoại tuyến"))
        assertFalse(miss.trigger_sos)
        assertTrue(RiskPolicy.isUnverified(miss.risk_level))
        assertFalse(RiskPolicy.isDangerous(miss.risk_level, miss.credit_score, miss.trigger_sos))
    }

    @Test
    fun neighbouringNumbersAreNotListed() {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001"))
        for (number in listOf("0900000000", "0900000002", "090000000", "09000000011", "900000001", "")) {
            assertFalse("number=$number", listed(number))
        }
    }

    @Test
    fun blankEntriesNeverMatchAHiddenNumber() {
        LocalOfflineBlacklist.setNumbers(listOf("", " ", "-", "."))
        for (number in listOf("", " ", "-", ".")) assertFalse("number='$number'", listed(number))
    }

    @Test
    fun duplicatesAndFormatsCollapse() {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001", "+84900000001", "84900000001", "0900 000 001"))
        for (number in listOf("0900000001", "+84900000001", "84900000001", "0900.000.001")) {
            assertTrue("number=$number", listed(number))
        }
    }

    @Test
    fun newListReplacesTheOldOne() {
        LocalOfflineBlacklist.setNumbers(listOf("0900000001"))
        LocalOfflineBlacklist.setNumbers(listOf("0900000002"))
        assertFalse(listed("0900000001"))
        assertTrue(listed("0900000002"))
        LocalOfflineBlacklist.setNumbers(emptyList())
        assertFalse(listed("0900000002"))
    }

    @Test
    fun changingTheSourceCollectionLaterHasNoEffect() {
        val source = mutableListOf("0900000001")
        LocalOfflineBlacklist.setNumbers(source)
        source.clear()
        assertTrue(listed("0900000001"))
    }

    @Test
    fun largeListKeepsFirstAndLastEntries() {
        LocalOfflineBlacklist.setNumbers((0 until 10_000).map { "09%08d".format(it) })
        assertTrue(listed("0900000000"))
        assertTrue(listed("0900009999"))
        assertFalse(listed("0900010000"))
    }
}
