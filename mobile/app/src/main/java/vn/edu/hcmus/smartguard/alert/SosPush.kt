package vn.edu.hcmus.smartguard.alert

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.domain.SOS_WITHOUT_ENTITY

data class SosAlertActions(
    val callPhone: String? = null,
    val location: LatLng? = null
)

data class ParsedSosPush(
    val entity: String?,
    val creditScore: Double,
    val reason: String,
    val actions: SosAlertActions
) {
    val alert: RedAlert
        get() = RedAlert(entity, creditScore, reason)
}

object SosPush {
    const val MAX_LOCATION_AGE_MS = 24L * 60L * 60L * 1000L
    const val MAX_FUTURE_SKEW_MS = 60L * 1000L
    private const val DELAYED_THRESHOLD_MS = 2L * 60L * 1000L
    private const val MAX_SENDER_NAME_LENGTH = 60
    private val WHITESPACE_RUN = Regex("\\s+")
    private val DISALLOWED_CHARS = Regex("[\\p{Cc}\\p{Cf}]")

    fun parse(
        data: Map<String, String>,
        sentTimeMs: Long,
        nowMs: Long = System.currentTimeMillis()
    ): ParsedSosPush? {
        val rawType = data["type"]?.trim().orEmpty()
        if (rawType.isNotEmpty() && !rawType.equals("SOS", ignoreCase = true)) {
            return null
        }
        val rawEntity = data["suspicious_entity"]?.trim().orEmpty()
        val rawUserId = data["user_id"]?.trim().orEmpty()
        if (rawType.isEmpty() && rawEntity.isEmpty() && rawUserId.isEmpty()) {
            return null
        }
        val entity = rawEntity.takeUnless { it.isEmpty() || it == SOS_WITHOUT_ENTITY }
        val creditScore = data["credit_score"]?.trim()?.toDoubleOrNull() ?: 0.0
        val senderName = data["sender_name"]
        val baseReason = if (entity == null) {
            SosMessage.pressedByHand(rawUserId, senderName)
        } else {
            SosMessage.forGuardian(rawUserId, senderName)
        }
        val delayedLine = formatDelayedSentTime(sentTimeMs, nowMs)
        val reason = if (delayedLine != null) "$baseReason\n$delayedLine" else baseReason
        val actions = SosAlertActions(
            callPhone = parseCallPhone(rawUserId.ifEmpty { null }),
            location = parseCoords(data["lat"], data["lng"])
        )
        return ParsedSosPush(
            entity = entity,
            creditScore = creditScore,
            reason = reason,
            actions = actions
        )
    }

    fun parseCoords(rawLat: String?, rawLng: String?): LatLng? {
        val latText = rawLat?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val lngText = rawLng?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val lat = latText.toDoubleOrNull() ?: return null
        val lng = lngText.toDoubleOrNull() ?: return null
        if (!lat.isFinite() || !lng.isFinite()) return null
        if (lat == 0.0 && lng == 0.0) return null
        return AreaAlert.validCoords(lat, lng)
    }

    fun isFreshSosLocation(timeMs: Long, nowMs: Long): Boolean =
        timeMs > 0L && nowMs - timeMs <= MAX_LOCATION_AGE_MS && timeMs - nowMs <= MAX_FUTURE_SKEW_MS

    fun formatDelayedSentTime(sentTimeMs: Long, nowMs: Long): String? {
        if (sentTimeMs <= 0L) return null
        val delay = nowMs - sentTimeMs
        if (delay <= DELAYED_THRESHOLD_MS) return null
        val formatter = SimpleDateFormat("HH:mm 'ngày' dd/MM", Locale.US)
        return "Gửi lúc ${formatter.format(Date(sentTimeMs))}"
    }

    fun sanitizeSenderName(raw: String?): String? {
        if (raw == null) return null
        val cleaned = raw
            .replace(DISALLOWED_CHARS, " ")
            .replace(WHITESPACE_RUN, " ")
            .trim()
        if (cleaned.isEmpty()) return null
        return cleaned.take(MAX_SENDER_NAME_LENGTH).trim()
    }

    fun parseCallPhone(rawUserId: String?): String? {
        val value = rawUserId?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        if (value.contains('*') || value.contains('#')) return null
        val normalized = PhoneValidator.normalize(value)
        return normalized.takeIf { PhoneValidator.isValid(it) }
    }
}
