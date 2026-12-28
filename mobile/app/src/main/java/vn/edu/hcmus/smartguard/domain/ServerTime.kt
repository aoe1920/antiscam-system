package vn.edu.hcmus.smartguard.domain

import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

object ServerTime {
    private val SHORT = DateTimeFormatter.ofPattern("HH:mm dd/MM")
    private val PATTERN =
        Regex("^(\\d{4}-\\d{2}-\\d{2})[T ](\\d{2}:\\d{2}(?::\\d{2})?)(?:\\.\\d+)?\\s*(Z|[+-]\\d{2}(?::?\\d{2})?)?$")

    fun parse(raw: String?): Instant? {
        val (date, time, offset) = PATTERN.find(raw.orEmpty().trim())?.destructured ?: return null
        val zone = when {
            offset.isEmpty() || offset == "Z" -> "+00:00"
            offset.length == 3 -> "$offset:00"
            offset.length == 5 -> offset.take(3) + ":" + offset.drop(3)
            else -> offset
        }
        return runCatching { OffsetDateTime.parse("${date}T$time$zone").toInstant() }.getOrNull()
    }

    fun short(at: Instant, zone: ZoneId = ZoneId.systemDefault()): String = at.atZone(zone).format(SHORT)
}
