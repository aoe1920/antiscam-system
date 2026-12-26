package vn.edu.hcmus.smartguard.domain

import java.math.RoundingMode
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.round
import vn.edu.hcmus.smartguard.data.remote.AreaAlertDto

data class LatLng(val lat: Double, val lng: Double) {
    fun isValid(): Boolean =
        lat.isFinite() && lng.isFinite() && abs(lat) <= 90.0 && abs(lng) <= 180.0

    fun roundedForQuery(): LatLng = LatLng(roundCoord(lat), roundCoord(lng))
}

enum class LocateError(val message: String) {
    UNSUPPORTED("Thiết bị không hỗ trợ lấy vị trí."),
    DENIED("Bạn chưa cho phép truy cập vị trí. Bản đồ đang dùng vị trí mặc định."),
    UNAVAILABLE("Không lấy được vị trí lúc này. Thử lại sau.")
}

data class AreaAlert(
    val id: String,
    val title: String,
    val coords: LatLng?,
    val distanceMeters: Double?,
    val level: String?,
    val tone: RiskTone,
    val levelLabel: String,
    val distanceText: String
) {
    val metaLine: String
        get() = if (distanceText.isEmpty()) levelLabel else "$levelLabel · $distanceText"

    companion object {
        val DEFAULT_CENTER = LatLng(10.762622, 106.682333)
        const val AREA_RADIUS_KM = 3
        const val AREA_RADIUS_METERS = 3_000.0
        const val LOCATION_MAX_AGE_MS = 10 * 60 * 1000L
        const val LOCATION_TIMEOUT_MS = 10_000L
        private const val CLOCK_SKEW_MS = 60_000L

        private val TITLE_PREFIX = Regex("^Cảnh báo lừa đảo \\(([A-Z_]+)\\):\\s*([\\s\\S]*)$")

        private val INCIDENT_LABEL = mapOf(
            "DEPOSIT_SCAM" to "Lừa cọc",
            "TASK_SCAM" to "Việc nhẹ lương cao",
            "AUTHORITY_IMPERSONATION" to "Mạo danh cơ quan",
            "PHISHING" to "Đường dẫn giả"
        )

        fun tidyAlertTitle(title: String): String {
            val trimmed = title.trim()
            val match = TITLE_PREFIX.matchEntire(trimmed) ?: return trimmed
            val label = INCIDENT_LABEL[match.groupValues[1]]
            val rest = match.groupValues[2].trim()
            if (rest.isEmpty()) return label ?: "Cảnh báo lừa đảo"
            return if (label != null) "$label: $rest" else rest
        }

        fun riskLabel(level: String?): String = when (level) {
            "SAFE" -> "An toàn"
            "CAUTION" -> "Thận trọng"
            "HIGH_RISK" -> "Nguy cơ cao"
            "CRITICAL" -> "Nguy hiểm"
            else -> "Chưa rõ"
        }

        fun formatDistance(meters: Double?): String {
            if (meters == null || !meters.isFinite() || meters < 0.0) return ""
            if (meters < 1000.0) return "${floor(meters + 0.5).toInt()} m"
            val symbols = DecimalFormatSymbols(Locale.US).apply {
                decimalSeparator = ','
                groupingSeparator = '.'
            }
            val formatter = DecimalFormat("#,##0.#", symbols).apply {
                roundingMode = RoundingMode.HALF_UP
            }
            return "${formatter.format(meters / 1000.0)} km"
        }

        fun validCoords(lat: Double?, lng: Double?): LatLng? {
            if (lat == null || lng == null) return null
            val point = LatLng(lat, lng)
            return if (point.isValid()) point else null
        }

        fun fromDtos(dtos: List<AreaAlertDto?>?): List<AreaAlert> {
            if (dtos == null) return emptyList()
            return dtos.mapNotNull { dto ->
                if (dto == null) return@mapNotNull null
                val id = dto.id?.trim()?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                val rawTitle = dto.title?.trim()?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                val level = dto.risk_level?.trim()?.takeIf { it.isNotEmpty() }
                val distance = dto.distance_meters?.takeIf { it.isFinite() && it >= 0.0 }
                AreaAlert(
                    id = id,
                    title = tidyAlertTitle(rawTitle),
                    coords = validCoords(dto.lat, dto.lng),
                    distanceMeters = distance,
                    level = level,
                    tone = RiskDisplay.of(level, null, null).tone,
                    levelLabel = riskLabel(level),
                    distanceText = formatDistance(distance)
                )
            }
        }

        fun isFreshLocation(timeMs: Long, nowMs: Long): Boolean =
            timeMs > 0L && nowMs - timeMs <= LOCATION_MAX_AGE_MS && timeMs - nowMs <= CLOCK_SKEW_MS

        fun formatAlertBadge(count: Int): String? = when {
            count <= 0 -> null
            count > 9 -> "9+"
            else -> count.toString()
        }

        fun bellDescription(count: Int): String =
            if (count > 0) "Cảnh báo quanh bạn, $count cảnh báo" else "Cảnh báo quanh bạn"

        fun googleMapsUrl(coords: LatLng): String =
            "https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}"
    }
}

private fun roundCoord(value: Double): Double {
    if (!value.isFinite()) return value
    val rounded = round(value * 1000.0) / 1000.0
    return if (rounded == 0.0) 0.0 else rounded
}
