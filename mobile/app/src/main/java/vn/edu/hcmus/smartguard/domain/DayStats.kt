package vn.edu.hcmus.smartguard.domain

import java.time.Instant
import java.time.ZoneId
import kotlin.math.roundToInt
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map

data class DayStatsRow(
    val tone: RiskTone,
    val label: String,
    val count: Int,
    val percent: Int
)

data class DayStats(
    val dayKey: String,
    val counts: Map<RiskTone, Int> = emptyMap()
) {
    fun countOf(tone: RiskTone): Int = (counts[tone] ?: 0).coerceAtLeast(0)

    val total: Int get() = RiskTone.entries.sumOf { countOf(it) }

    val dangerous: Int get() = countOf(RiskTone.HIGH_RISK) + countOf(RiskTone.CRITICAL)

    val caution: Int get() = countOf(RiskTone.CAUTION)

    val safe: Int get() = countOf(RiskTone.SAFE)

    val unknown: Int get() = countOf(RiskTone.UNKNOWN)

    val isEmpty: Boolean get() = total == 0

    val safePercent: Int? get() = if (isEmpty) null else (safe * 100.0 / total).roundToInt()

    fun forDay(targetDayKey: String): DayStats {
        if (targetDayKey != dayKey) return empty(targetDayKey)
        return DayStats(
            dayKey = targetDayKey,
            counts = RiskTone.entries.associateWith { countOf(it) }
        )
    }

    fun countedLikeTheWeb(): DayStats =
        copy(counts = counts + mapOf(RiskTone.SAFE to safe + unknown, RiskTone.UNKNOWN to 0))

    fun increment(tone: RiskTone, targetDayKey: String): DayStats {
        val base = forDay(targetDayKey)
        val updated = base.counts.toMutableMap()
        updated[tone] = base.countOf(tone) + 1
        return DayStats(dayKey = targetDayKey, counts = updated)
    }

    fun rows(): List<DayStatsRow> {
        val sum = total
        return RiskTone.entries.map { tone ->
            DayStatsRow(
                tone = tone,
                label = labelOf(tone),
                count = countOf(tone),
                percent = if (sum == 0) 0 else (countOf(tone) * 100.0 / sum).roundToInt()
            )
        }
    }

    companion object {
        fun empty(dayKey: String): DayStats =
            DayStats(dayKey = dayKey, counts = RiskTone.entries.associateWith { 0 })

        fun fromHistory(records: List<Map<String, Any?>>, now: Long, zone: ZoneId = ZoneId.systemDefault()): DayStats {
            val today = dayKey(now, zone)
            val counts = records
                .filter { record ->
                    val at = ServerTime.parse(record["created_at"] as? String)
                    at != null && dayKey(at.toEpochMilli(), zone) == today
                }
                .mapNotNull(::toneOf)
                .groupingBy { it }
                .eachCount()
            return DayStats(today, counts).forDay(today)
        }

        private fun toneOf(record: Map<String, Any?>): RiskTone? {
            val level = (record["risk_level"] as? String)?.takeIf { it in RiskPolicy.LEVELS }
                ?: (record["credit_score"] as? Number)?.toDouble()?.takeIf(Double::isFinite)?.let(RiskPolicy::levelForScore)
            return when (level) {
                "SAFE" -> RiskTone.SAFE
                "CAUTION" -> RiskTone.CAUTION
                "HIGH_RISK" -> RiskTone.HIGH_RISK
                "CRITICAL" -> RiskTone.CRITICAL
                else -> null
            }
        }

        fun dayKey(now: Long, zone: ZoneId = ZoneId.systemDefault()): String =
            Instant.ofEpochMilli(now).atZone(zone).toLocalDate().toString()

        fun labelOf(tone: RiskTone): String = when (tone) {
            RiskTone.SAFE -> "An toàn"
            RiskTone.UNKNOWN -> "Chưa có dữ liệu ghi nhận"
            RiskTone.CAUTION -> "Thận trọng"
            RiskTone.HIGH_RISK -> "Nguy cơ cao"
            RiskTone.CRITICAL -> "Nguy hiểm"
        }
    }
}

interface DayStatsStorage {
    fun readDay(): String?
    fun readCount(tone: RiskTone): Int
    fun write(dayKey: String, counts: Map<RiskTone, Int>)
}

class DayStatsLedger(
    private val zone: () -> ZoneId = ZoneId::systemDefault
) {
    private val lock = Any()
    private val version = MutableStateFlow(0L)

    fun record(storage: DayStatsStorage, tone: RiskTone, now: Long = System.currentTimeMillis()): DayStats =
        synchronized(lock) {
            val key = DayStats.dayKey(now, zone())
            val next = readLocked(storage, key).increment(tone, key)
            storage.write(next.dayKey, next.counts)
            version.value += 1L
            next
        }

    fun today(storage: DayStatsStorage, now: Long = System.currentTimeMillis()): DayStats =
        synchronized(lock) {
            readLocked(storage, DayStats.dayKey(now, zone()))
        }

    fun flow(storageProvider: () -> DayStatsStorage, clock: () -> Long = System::currentTimeMillis): Flow<DayStats> =
        version.map { today(storageProvider(), clock()) }

    private fun readLocked(storage: DayStatsStorage, expectedDay: String): DayStats {
        val storedDay = storage.readDay()
        if (storedDay != expectedDay) return DayStats.empty(expectedDay)
        val counts = RiskTone.entries.associateWith { tone ->
            storage.readCount(tone).coerceAtLeast(0)
        }
        return DayStats(dayKey = expectedDay, counts = counts)
    }
}
