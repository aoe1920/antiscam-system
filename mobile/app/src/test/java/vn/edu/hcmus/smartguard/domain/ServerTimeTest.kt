package vn.edu.hcmus.smartguard.domain

import java.time.Instant
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ServerTimeTest {
    @Test
    fun everyShapeTheServerSendsIsTheSameMoment() {
        val expected = Instant.parse("2026-12-28T03:04:05Z")
        listOf(
            "2026-12-28T03:04:05Z",
            "2026-12-28T03:04:05",
            "2026-12-28 03:04:05",
            "2026-12-28T03:04:05.123456+00:00",
            "2026-12-28 03:04:05.5+00",
            "2026-12-28T10:04:05+07:00",
            "2026-12-28T10:04:05+0700",
            " 2026-12-28T10:04:05+07 ",
            "2026-12-27T22:04:05-05:00"
        ).forEach { assertEquals(it, expected, ServerTime.parse(it)) }
        assertEquals(Instant.parse("2026-12-28T03:04:00Z"), ServerTime.parse("2026-12-28T03:04"))
    }

    @Test
    fun brokenTimesGiveNothing() {
        listOf(null, "", "hôm qua", "2026-12-28", "2026-13-28T03:04:05Z", "2026-12-28T25:04:05Z", "1798426800")
            .forEach { assertNull(it, ServerTime.parse(it)) }
    }

    @Test
    fun shortTimeUsesTheZoneOfThePhone() {
        val at = Instant.parse("2026-12-28T18:05:00Z")
        assertEquals("01:05 29/12", ServerTime.short(at, ZoneId.of("Asia/Ho_Chi_Minh")))
        assertEquals("18:05 28/12", ServerTime.short(at, ZoneId.of("UTC")))
    }
}
