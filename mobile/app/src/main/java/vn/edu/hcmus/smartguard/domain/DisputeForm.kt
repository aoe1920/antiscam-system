package vn.edu.hcmus.smartguard.domain

import java.time.DayOfWeek
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.util.Locale
import vn.edu.hcmus.smartguard.data.remote.DisputeSubmitPayload

enum class DisputeField {
    REPORT_ID,
    NAME,
    PHONE,
    CITIZEN_ID,
    REASON
}

class DisputeDraft(
    val reportId: String = "",
    val name: String = "",
    val phone: String = "",
    val citizenId: String = "",
    val reason: String = ""
) {
    fun copy(
        reportId: String = this.reportId,
        name: String = this.name,
        phone: String = this.phone,
        citizenId: String = this.citizenId,
        reason: String = this.reason
    ): DisputeDraft = DisputeDraft(reportId, name, phone, citizenId, reason)

    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is DisputeDraft) return false
        return reportId == other.reportId &&
            name == other.name &&
            phone == other.phone &&
            citizenId == other.citizenId &&
            reason == other.reason
    }

    override fun hashCode(): Int {
        var result = reportId.hashCode()
        result = 31 * result + name.hashCode()
        result = 31 * result + phone.hashCode()
        result = 31 * result + citizenId.hashCode()
        result = 31 * result + reason.hashCode()
        return result
    }

    override fun toString(): String = "DisputeDraft(reportId=$reportId)"
}

object DisputeForm {
    const val REASON_MIN = 10

    private val SHORT_REPORT_ID = Regex("^rep_[a-z0-9_]{3,}$", RegexOption.IGNORE_CASE)
    private val UUID_REPORT_ID = Regex(
        "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
        RegexOption.IGNORE_CASE
    )
    private val PHONE_PATTERN = Regex("^0\\d{9,10}$")
    private val CITIZEN_ID_PATTERN = Regex("^\\d{12}$")
    private val WHITESPACE = Regex("[\\s\\h]")
    private val ISO_TIME = Regex(
        "^(\\d{4}-\\d{2}-\\d{2})[T ](\\d{2}:\\d{2}(?::\\d{2})?(?:\\.\\d{1,9})?)\\s*(Z|[+-]\\d{2}(?::?\\d{2})?)?$",
        RegexOption.IGNORE_CASE
    )

    fun isValidReportId(raw: String): Boolean {
        val value = raw.trim()
        return SHORT_REPORT_ID.matches(value) || UUID_REPORT_ID.matches(value)
    }

    fun cleanCitizenId(raw: String): String = raw.replace(WHITESPACE, "")

    fun validate(draft: DisputeDraft): Map<DisputeField, String> {
        val errors = linkedMapOf<DisputeField, String>()
        if (!isValidReportId(draft.reportId)) {
            errors[DisputeField.REPORT_ID] = "Mã báo cáo chưa đúng. Chép lại mã hồ sơ nhận được khi tố cáo."
        }
        val name = draft.name.trim()
        if (name.length !in 2..100) {
            errors[DisputeField.NAME] = "Họ tên từ 2 đến 100 ký tự."
        } else if (name.any { it.isDigit() }) {
            errors[DisputeField.NAME] = "Họ tên không chứa chữ số."
        }
        val phone = PhoneValidator.normalize(draft.phone.trim())
        if (!PHONE_PATTERN.matches(phone)) {
            errors[DisputeField.PHONE] = "Số điện thoại phải có 10 hoặc 11 chữ số."
        }
        if (!CITIZEN_ID_PATTERN.matches(cleanCitizenId(draft.citizenId))) {
            errors[DisputeField.CITIZEN_ID] = "Số CCCD gồm đúng 12 chữ số."
        }
        if (draft.reason.trim().length < REASON_MIN) {
            errors[DisputeField.REASON] = "Giải trình ít nhất $REASON_MIN ký tự."
        }
        return errors
    }

    fun toPayload(draft: DisputeDraft): DisputeSubmitPayload = DisputeSubmitPayload(
        report_id = draft.reportId.trim(),
        applicant_name = draft.name.trim(),
        applicant_phone = PhoneValidator.normalize(draft.phone.trim()),
        citizen_id = cleanCitizenId(draft.citizenId),
        reason = draft.reason.trim()
    )

    fun formatDeadline(iso: String?, zone: ZoneId = ZoneId.systemDefault()): String {
        val raw = iso?.trim().orEmpty()
        if (raw.isEmpty()) return ""
        val instant = parseInstant(raw) ?: return ""
        val local = instant.atZone(zone)
        return "%02d:%02d %s, %02d/%02d".format(
            Locale.ROOT,
            local.hour,
            local.minute,
            weekdayName(local.dayOfWeek),
            local.dayOfMonth,
            local.monthValue
        )
    }

    private fun parseInstant(raw: String): Instant? {
        val match = ISO_TIME.find(raw) ?: return null
        val (date, time, offset) = match.destructured
        val normalizedOffset = when {
            offset.isEmpty() || offset.equals("Z", ignoreCase = true) -> "+00:00"
            offset.length == 3 -> "$offset:00"
            offset.length == 5 -> "${offset.take(3)}:${offset.drop(3)}"
            else -> offset
        }
        return runCatching { OffsetDateTime.parse("${date}T$time$normalizedOffset").toInstant() }.getOrNull()
    }

    private fun weekdayName(day: DayOfWeek): String = when (day) {
        DayOfWeek.SUNDAY -> "Chủ Nhật"
        DayOfWeek.MONDAY -> "Thứ Hai"
        DayOfWeek.TUESDAY -> "Thứ Ba"
        DayOfWeek.WEDNESDAY -> "Thứ Tư"
        DayOfWeek.THURSDAY -> "Thứ Năm"
        DayOfWeek.FRIDAY -> "Thứ Sáu"
        DayOfWeek.SATURDAY -> "Thứ Bảy"
    }
}
