package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class DayLabelTest {
    @Test
    fun `names every weekday`() {
        val week = (21..27).map { DayLabel.of("2026-12-$it") }
        assertEquals(
            listOf("Thứ Hai 21", "Thứ Ba 22", "Thứ Tư 23", "Thứ Năm 24", "Thứ Sáu 25", "Thứ Bảy 26", "Chủ Nhật 27"),
            week
        )
    }

    @Test
    fun `drops the leading zero of the day`() {
        assertEquals("Thứ Sáu 1", DayLabel.of("2027-01-01"))
    }

    @Test
    fun `falls back when the key is not a date`() {
        assertEquals("hôm nay", DayLabel.of(""))
        assertEquals("hôm nay", DayLabel.of("2026-13-40"))
    }
}
