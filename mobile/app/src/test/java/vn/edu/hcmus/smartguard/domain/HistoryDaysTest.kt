package vn.edu.hcmus.smartguard.domain

import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Test

class HistoryDaysTest {
    private val vietnam = ZoneId.of("Asia/Ho_Chi_Minh")
    private val today = LocalDate.of(2026, 12, 31)

    private fun entry(value: String, at: String?, zone: ZoneId = vietnam) =
        HistoryEntry.from(mapOf("entity_type" to "bank_account", "entity_value" to value, "created_at" to at), zone)

    @Test
    fun checksAreGroupedByTheDayOnThisPhone() {
        val list = listOf(
            entry("a", "2026-12-30T17:30:00Z"),
            entry("b", "2026-12-30T16:30:00Z"),
            entry("c", "2026-12-30T01:00:00Z"),
            entry("d", "2026-12-28T05:00:00Z"),
            entry("e", "2025-12-31T05:00:00Z")
        )
        val days = HistoryDays.group(list, today)
        assertEquals(listOf("Hôm nay", "Hôm qua", "Ngày 28/12", "Ngày 31/12/2025"), days.map { it.label })
        assertEquals(listOf(listOf("a"), listOf("b", "c"), listOf("d"), listOf("e")), days.map { day -> day.entries.map { it.value } })
        assertEquals("00:30", list[0].clock)
        assertEquals("17:30", entry("a", "2026-12-30T17:30:00Z", ZoneId.of("UTC")).clock)
    }

    @Test
    fun checksWithoutATimeStillShowAtTheEnd() {
        val list = listOf(entry("a", null), entry("b", "2026-12-31T01:00:00Z"), entry("c", "hỏng"))
        val days = HistoryDays.group(list, today)
        assertEquals(listOf("Hôm nay", "Không rõ ngày"), days.map { it.label })
        assertEquals(listOf("a", "c"), days.last().entries.map { it.value })
        assertEquals(null, days.last().entries.first().clock)
        assertEquals(emptyList<HistoryDay>(), HistoryDays.group(emptyList(), today))
    }

    @Test
    fun showingMoreNeverRepeatsOrLosesACheck() {
        val all = List(100) { entry("$it", if (it % 7 == 0) null else "2026-12-%02dT%02d:00:00Z".format(31 - it / 10, 23 - it % 24)) }
        var limit = HistoryDays.FIRST_PAGE
        while (limit < all.size) {
            assertEquals(all.take(limit).map { it.value }.toSet(), shown(all, limit))
            limit += HistoryDays.NEXT_PAGE
        }
        assertEquals(100, shown(all, limit).size)
    }

    private fun shown(all: List<HistoryEntry>, limit: Int): Set<String> {
        val values = HistoryDays.group(all.take(limit), today).flatMap { it.entries }.map { it.value }
        assertEquals(values.size, values.toSet().size)
        return values.toSet()
    }
}
