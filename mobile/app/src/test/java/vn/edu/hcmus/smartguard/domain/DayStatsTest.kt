package vn.edu.hcmus.smartguard.domain

import java.time.LocalDateTime
import java.time.ZoneId
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DayStatsTest {
    private val hcm = ZoneId.of("Asia/Ho_Chi_Minh")

    private fun epochAt(year: Int, month: Int, day: Int, hour: Int, minute: Int, second: Int): Long =
        LocalDateTime.of(year, month, day, hour, minute, second).atZone(hcm).toInstant().toEpochMilli()

    private class MemoryStorage(
        var day: String? = null,
        val counts: MutableMap<RiskTone, Int> = mutableMapOf()
    ) : DayStatsStorage {
        override fun readDay(): String? = day
        override fun readCount(tone: RiskTone): Int = counts[tone] ?: 0
        override fun write(dayKey: String, counts: Map<RiskTone, Int>) {
            day = dayKey
            this.counts.clear()
            this.counts.putAll(counts)
        }
    }

    @Test
    fun emptyStatsHasZeroTotalsAndZeroPercents() {
        val stats = DayStats.empty("2026-12-26")
        assertTrue(stats.isEmpty)
        assertEquals(0, stats.total)
        assertEquals(0, stats.dangerous)
        assertEquals(0, stats.caution)
        val rows = stats.rows()
        assertEquals(5, rows.size)
        assertEquals(
            listOf("An toàn", "Chưa có dữ liệu ghi nhận", "Thận trọng", "Nguy cơ cao", "Nguy hiểm"),
            rows.map { it.label }
        )
        assertTrue(rows.all { it.count == 0 && it.percent == 0 })
    }

    @Test
    fun dangerousCombinesHighRiskAndCriticalAndClampsNegativeCounts() {
        val stats = DayStats(
            dayKey = "2026-12-26",
            counts = mapOf(
                RiskTone.SAFE to -5,
                RiskTone.UNKNOWN to 2,
                RiskTone.CAUTION to 3,
                RiskTone.HIGH_RISK to 4,
                RiskTone.CRITICAL to 5
            )
        )
        assertFalse(stats.isEmpty)
        assertEquals(0, stats.safe)
        assertEquals(2, stats.unknown)
        assertEquals(3, stats.caution)
        assertEquals(9, stats.dangerous)
        assertEquals(14, stats.total)
    }

    @Test
    fun percentagesAreRoundedTheSameWayAsOnTheWeb() {
        fun percents(vararg counts: Pair<RiskTone, Int>) =
            DayStats("2026-12-26", mapOf(*counts)).rows().filter { it.count > 0 }.map { it.percent }

        assertEquals(listOf(33, 33, 33), percents(RiskTone.SAFE to 1, RiskTone.CAUTION to 1, RiskTone.CRITICAL to 1))
        assertEquals(listOf(17, 17, 67), percents(RiskTone.SAFE to 1, RiskTone.CAUTION to 1, RiskTone.CRITICAL to 4))
        assertEquals(listOf(13, 88), percents(RiskTone.SAFE to 1, RiskTone.CRITICAL to 7))
        assertEquals(listOf(0, 100), percents(RiskTone.HIGH_RISK to 1, RiskTone.CRITICAL to 999))
        val stats = DayStats("2026-12-26", mapOf(RiskTone.SAFE to 1, RiskTone.CAUTION to 2))
        assertEquals(stats.safePercent, stats.rows().first().percent)
    }

    @Test
    fun countsOnThisPhoneFollowTheWebRuleForUnreportedNumbers() {
        val stats = DayStats("2026-12-26", mapOf(RiskTone.SAFE to 1, RiskTone.UNKNOWN to 2, RiskTone.CRITICAL to 1)).countedLikeTheWeb()
        assertEquals(3, stats.safe)
        assertEquals(0, stats.unknown)
        assertEquals(4, stats.total)
        assertEquals(75, stats.safePercent)
        assertEquals(DayStats.empty("2026-12-26"), DayStats.empty("2026-12-26").countedLikeTheWeb())
    }

    @Test
    fun accountHistoryIsCountedTheSameWayAsOnTheWeb() {
        fun record(at: String?, level: Any?, score: Any? = null) =
            mapOf<String, Any?>("created_at" to at, "risk_level" to level, "credit_score" to score)

        val records = listOf(
            record("2026-12-25T17:00:00Z", "SAFE", 100.0),
            record("2026-12-26 16:59:59.5+00", "CRITICAL", 5.0),
            record("2026-12-26T03:00:00+00:00", "HIGH_RISK", 60.0),
            record("2026-12-26T03:00:00Z", "CAUTION", 60.0),
            record("2026-12-26T03:00:00Z", null, 10.0),
            record("2026-12-26T03:00:00Z", "LẠ", 90),
            record("2026-12-26T03:00:00Z", null, null),
            record("2026-12-26T03:00:00Z", null, Double.NaN),
            record("2026-12-25T16:59:59Z", "CRITICAL", 5.0),
            record("2026-12-26T17:00:00Z", "CRITICAL", 5.0),
            record(null, "CRITICAL", 5.0),
            record("hôm nay", "CRITICAL", 5.0)
        )
        val stats = DayStats.fromHistory(records, epochAt(2026, 12, 26, 12, 0, 0), hcm)
        assertEquals("2026-12-26", stats.dayKey)
        assertEquals(6, stats.total)
        assertEquals(2, stats.safe)
        assertEquals(1, stats.caution)
        assertEquals(1, stats.countOf(RiskTone.HIGH_RISK))
        assertEquals(2, stats.countOf(RiskTone.CRITICAL))
        assertEquals(0, stats.unknown)
        assertEquals(DayStats.empty("2026-12-26"), DayStats.fromHistory(emptyList(), epochAt(2026, 12, 26, 12, 0, 0), hcm))
    }

    @Test
    fun resetsToZeroAtLocalMidnightRollover() {
        val storage = MemoryStorage()
        val ledger = DayStatsLedger { hcm }
        val beforeMidnight = epochAt(2026, 12, 26, 23, 59, 59)
        val afterMidnight = epochAt(2026, 12, 27, 0, 0, 0)

        ledger.record(storage, RiskTone.CRITICAL, beforeMidnight)
        ledger.record(storage, RiskTone.CAUTION, beforeMidnight)
        val day1 = ledger.today(storage, beforeMidnight)
        assertEquals("2026-12-26", day1.dayKey)
        assertEquals(2, day1.total)
        assertEquals(1, day1.dangerous)
        assertEquals(1, day1.caution)

        val rolled = ledger.today(storage, afterMidnight)
        assertEquals("2026-12-27", rolled.dayKey)
        assertEquals(0, rolled.total)
        assertTrue(rolled.isEmpty)

        ledger.record(storage, RiskTone.SAFE, afterMidnight)
        val day2 = ledger.today(storage, afterMidnight)
        assertEquals("2026-12-27", day2.dayKey)
        assertEquals(1, day2.total)
        assertEquals(1, day2.safe)
        assertEquals(0, day2.dangerous)
        assertEquals(0, storage.readCount(RiskTone.CRITICAL))
    }

    @Test
    fun handlesCorruptedNegativeAndMissingStorageSafely() {
        val storage = MemoryStorage(
            day = "2026-12-26",
            counts = mutableMapOf(RiskTone.SAFE to -10, RiskTone.HIGH_RISK to 2)
        )
        val ledger = DayStatsLedger { hcm }
        val now = epochAt(2026, 12, 26, 12, 0, 0)
        val stats = ledger.today(storage, now)
        assertEquals(0, stats.safe)
        assertEquals(2, stats.dangerous)
        assertEquals(2, stats.total)

        val missingDay = MemoryStorage(day = null, counts = mutableMapOf(RiskTone.CRITICAL to 9))
        assertEquals(0, ledger.today(missingDay, now).total)
    }

    @Test
    fun concurrentRecordsDoNotLoseAnyIncrement() {
        val storage = MemoryStorage()
        val ledger = DayStatsLedger { hcm }
        val now = epochAt(2026, 12, 26, 15, 30, 0)
        val threads = 8
        val perThread = 250
        val pool = Executors.newFixedThreadPool(threads)
        val ready = CountDownLatch(threads)
        val start = CountDownLatch(1)
        val done = CountDownLatch(threads)
        try {
            for (t in 0 until threads) {
                pool.execute {
                    ready.countDown()
                    start.await()
                    val tone = RiskTone.entries[t % RiskTone.entries.size]
                    repeat(perThread) { ledger.record(storage, tone, now) }
                    done.countDown()
                }
            }
            assertTrue(ready.await(5, TimeUnit.SECONDS))
            start.countDown()
            assertTrue(done.await(15, TimeUnit.SECONDS))
        } finally {
            pool.shutdownNow()
        }

        val stats = ledger.today(storage, now)
        assertEquals(threads * perThread, stats.total)
    }

    @Test
    fun flowEmitsInitialValueAndUpdatesOnNewRecords() = runBlocking {
        val storage = MemoryStorage()
        val ledger = DayStatsLedger { hcm }
        val now = epochAt(2026, 12, 26, 10, 0, 0)

        val initial = ledger.flow({ storage }, { now }).first()
        assertEquals(0, initial.total)

        val received = mutableListOf<Int>()
        val subscribed = CompletableDeferred<Unit>()
        val collector = launch {
            ledger.flow({ storage }, { now })
                .onEach { if (it.total == 0) subscribed.complete(Unit) }
                .take(2)
                .toList()
                .mapTo(received) { it.total }
        }
        subscribed.await()
        ledger.record(storage, RiskTone.CRITICAL, now)
        collector.join()
        assertEquals(listOf(0, 1), received)
    }

    @Test
    fun safePercentIsUnknownWithoutChecks() {
        assertNull(DayStats.empty("2026-12-28").safePercent)
    }

    @Test
    fun safePercentRoundsLikeTheWeb() {
        fun of(safe: Int, other: Int) =
            DayStats("2026-12-28", mapOf(RiskTone.SAFE to safe, RiskTone.CRITICAL to other)).safePercent
        assertEquals(0, of(0, 3))
        assertEquals(33, of(1, 2))
        assertEquals(67, of(2, 1))
        assertEquals(100, of(4, 0))
    }
}
