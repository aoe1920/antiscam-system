package vn.edu.hcmus.smartguard.data.local

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.OfflineListDto

class OfflineBlacklistTest {
    @After
    fun tearDown() {
        LocalOfflineBlacklist.clearForTest()
    }

    @Test
    fun hashVectorMatchesApiContractExactly() {
        assertEquals(
            "4babbb4947f556fab9c7dba652a1b5b9ba58923cc56e60a1dc04920a87551865",
            LocalOfflineBlacklist.hashPhone("+84 900 000 123")
        )
        assertEquals(
            "687f6969af1cef6087e0d2707f85f48cf38b81f59ad7a6611d8f3b4eff8151f9",
            LocalOfflineBlacklist.hashAccount("9704 0000 0123")
        )
    }

    @Test
    fun replacesListOn200RejectsWrongPrefixAndRemovesAppealedEntries() {
        val dto1 = OfflineListDto(
            prefix = "smartguard-offline-v1",
            phones = listOf(LocalOfflineBlacklist.hashPhone("0900000123")),
            accounts = listOf(LocalOfflineBlacklist.hashAccount("190000000123"))
        )
        assertTrue(LocalOfflineBlacklist.replaceFromServer(dto1, "\"v1\"", nowMs = 1_700_000_000_000L))
        assertEquals("CRITICAL", LocalOfflineBlacklist.checkOffline("phone_number", "0900000123").risk_level)
        assertEquals("CRITICAL", LocalOfflineBlacklist.checkOffline("bank_account", "190000000123").risk_level)
        assertTrue(LocalOfflineBlacklist.checkOffline("phone_number", "0900000123").message.contains("cập nhật lúc"))

        // Wrong prefix must be rejected and keep old list
        val bad = OfflineListDto(prefix = "wrong-v2", phones = emptyList(), accounts = emptyList())
        assertFalse(LocalOfflineBlacklist.replaceFromServer(bad, "\"v2\""))
        assertEquals("CRITICAL", LocalOfflineBlacklist.checkOffline("phone_number", "0900000123").risk_level)

        // Subsequent 200 without old number removes appealed number
        val dto2 = OfflineListDto(prefix = "smartguard-offline-v1", phones = emptyList(), accounts = emptyList())
        assertTrue(LocalOfflineBlacklist.replaceFromServer(dto2, "\"v3\""))
        assertEquals("UNVERIFIED_OFFLINE", LocalOfflineBlacklist.checkOffline("phone_number", "0900000123").risk_level)
    }

    @Test
    fun fiveThousandEntriesLookupUnder50MsAndUnder1MB() {
        val phones = (0 until 5_000).map { i -> LocalOfflineBlacklist.hashPhone("090%07d".format(i)) }
        val approxJsonBytes = phones.sumOf { it.length + 3 }
        assertTrue("bytes=$approxJsonBytes", approxJsonBytes < 1_000_000)

        val dto = OfflineListDto(prefix = "smartguard-offline-v1", phones = phones, accounts = emptyList())
        assertTrue(LocalOfflineBlacklist.replaceFromServer(dto, "\"5k\"", nowMs = 1_700_000_000_000L))

        val startNs = System.nanoTime()
        val hit = LocalOfflineBlacklist.checkOffline("phone_number", "0900004999")
        val miss = LocalOfflineBlacklist.checkOffline("phone_number", "0919999999")
        val elapsedMs = (System.nanoTime() - startNs) / 1_000_000.0

        assertEquals("CRITICAL", hit.risk_level)
        assertEquals("UNVERIFIED_OFFLINE", miss.risk_level)
        assertTrue("elapsedMs=$elapsedMs", elapsedMs < 50.0)
    }
}
