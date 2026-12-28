package vn.edu.hcmus.smartguard.domain

import java.time.LocalDate

object DayLabel {
    private val WEEKDAYS = listOf("Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật")

    fun of(dayKey: String): String {
        val date = runCatching { LocalDate.parse(dayKey) }.getOrNull() ?: return "hôm nay"
        return "${WEEKDAYS[date.dayOfWeek.value - 1]} ${date.dayOfMonth}"
    }
}
