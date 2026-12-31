package vn.edu.hcmus.smartguard.domain

import java.time.LocalDate
import java.time.format.DateTimeFormatter

data class HistoryDay(val label: String, val entries: List<HistoryEntry>)

object HistoryDays {
    const val FIRST_PAGE = 10
    const val NEXT_PAGE = 20
    private const val NO_DATE = "Không rõ ngày"
    private val SHORT = DateTimeFormatter.ofPattern("dd/MM")
    private val FULL = DateTimeFormatter.ofPattern("dd/MM/yyyy")

    fun group(entries: List<HistoryEntry>, today: LocalDate): List<HistoryDay> {
        val byDay = entries.groupBy { it.day }
        val dated = byDay.keys.filterNotNull().sortedDescending().map { HistoryDay(label(it, today), byDay.getValue(it)) }
        return dated + listOfNotNull(byDay[null]?.let { HistoryDay(NO_DATE, it) })
    }

    fun label(day: LocalDate, today: LocalDate): String = when (day) {
        today -> "Hôm nay"
        today.minusDays(1) -> "Hôm qua"
        else -> "Ngày ${day.format(if (day.year == today.year) SHORT else FULL)}"
    }
}
