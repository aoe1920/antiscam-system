package vn.edu.hcmus.smartguard.domain

import java.util.Locale
import vn.edu.hcmus.smartguard.data.device.PickedImage

enum class ReportTargetType(
    val apiValue: String,
    val label: String,
    val fieldLabel: String,
    val placeholder: String
) {
    BANK_ACCOUNT(
        apiValue = "bank_account",
        label = "STK",
        fieldLabel = "Số tài khoản đã nhận tiền",
        placeholder = "Ví dụ: 1903 8129 4010 18"
    ),
    PHONE_NUMBER(
        apiValue = "phone_number",
        label = "SĐT",
        fieldLabel = "Số điện thoại kẻ gian dùng",
        placeholder = "Ví dụ: 0365 862 273"
    ),
    DOMAIN(
        apiValue = "domain",
        label = "Website",
        fieldLabel = "Địa chỉ website",
        placeholder = "Ví dụ: vietcombank-xacthuc.com"
    ),
    SOCIAL_PROFILE(
        apiValue = "social_profile",
        label = "Mạng xã hội",
        fieldLabel = "Link Facebook, Zalo hoặc Telegram",
        placeholder = "Ví dụ: https://facebook.com/tai.khoan.la"
    );

    companion object {
        fun fromApi(raw: String?): ReportTargetType {
            val key = raw?.trim()?.lowercase(Locale.ROOT)
            return entries.firstOrNull { it.apiValue == key } ?: BANK_ACCOUNT
        }
    }
}

enum class IncidentType(
    val apiValue: String,
    val label: String,
    val hint: String
) {
    DEPOSIT_SCAM(
        apiValue = "DEPOSIT_SCAM",
        label = "Lừa cọc phòng trọ, nhà ở",
        hint = "Chuyển cọc giữ chỗ rồi bị chặn liên lạc"
    ),
    TASK_SCAM(
        apiValue = "TASK_SCAM",
        label = "Việc nhẹ lương cao",
        hint = "Nạp tiền làm nhiệm vụ, hứa hoàn hoa hồng"
    ),
    AUTHORITY_IMPERSONATION(
        apiValue = "AUTHORITY_IMPERSONATION",
        label = "Mạo danh cơ quan",
        hint = "Giả công an, tòa án, yêu cầu chuyển tiền"
    ),
    PHISHING(
        apiValue = "PHISHING",
        label = "Đường dẫn giả mạo",
        hint = "Trang giả ngân hàng hoặc dịch vụ công"
    )
}

enum class ReportField {
    TARGET_VALUE,
    INCIDENT,
    DESCRIPTION,
    EVIDENCE,
    AGREED
}

data class ReportDraft(
    val targetType: ReportTargetType = ReportTargetType.BANK_ACCOUNT,
    val targetValue: String = "",
    val incident: IncidentType? = null,
    val description: String = "",
    val evidence: PickedImage? = null,
    val agreed: Boolean = false
)

object ReportForm {
    const val DESC_MIN = 20
    const val DESC_MAX = 2_000
    const val EVIDENCE_MAX_BYTES = PickedImage.MAX_BYTES

    val STEP_TITLES = listOf("Đối tượng", "Sự việc", "Bằng chứng")

    private val ACCOUNT_SEPARATORS = Regex("[\\s\\h.-]")
    private val ACCOUNT_PATTERN = Regex("^\\d{6,19}$")
    private val PHONE_PATTERN = Regex("^0\\d{9,10}$")
    private val SCHEME_PATTERN = Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://")
    private val DOMAIN_PATTERN = Regex("^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}$")
    private val WHITESPACE = Regex("[\\s\\h]")
    private val ALLOWED_MIMES = setOf("image/png", "image/jpeg")

    fun empty(
        targetType: ReportTargetType = ReportTargetType.BANK_ACCOUNT,
        targetValue: String = ""
    ): ReportDraft = ReportDraft(
        targetType = targetType,
        targetValue = targetValue
    )

    fun normalizeTarget(type: ReportTargetType, raw: String): String? {
        val value = raw.trim()
        if (value.isEmpty()) return null
        return when (type) {
            ReportTargetType.BANK_ACCOUNT -> {
                val digits = value.replace(ACCOUNT_SEPARATORS, "")
                digits.takeIf { ACCOUNT_PATTERN.matches(it) }
            }
            ReportTargetType.PHONE_NUMBER -> {
                val phone = PhoneValidator.normalize(value)
                phone.takeIf { PHONE_PATTERN.matches(it) }
            }
            ReportTargetType.DOMAIN -> {
                val host = value.replace(SCHEME_PATTERN, "")
                    .substringBefore('/')
                    .substringBefore('?')
                    .substringBefore('#')
                    .lowercase(Locale.ROOT)
                host.takeIf { DOMAIN_PATTERN.matches(it) }
            }
            ReportTargetType.SOCIAL_PROFILE -> {
                value.takeIf { it.length in 3..256 && !WHITESPACE.containsMatchIn(it) }
            }
        }
    }

    fun formatSummaryTarget(type: ReportTargetType, raw: String): String {
        val normalized = normalizeTarget(type, raw) ?: raw.trim()
        val shown = if (type == ReportTargetType.PHONE_NUMBER) PhoneFormat.format(normalized) else normalized
        return "${type.label}: $shown"
    }

    fun descriptionLength(description: String): Int = description.trim().length

    fun descriptionCounter(description: String): String = "${descriptionLength(description)}/2.000 ký tự"

    fun checkEvidence(evidence: PickedImage?): String? {
        if (evidence == null) return "Cần ảnh biên lai chuyển khoản để chống tố cáo sai sự thật."
        if (evidence.mime !in ALLOWED_MIMES) return "Ảnh phải là PNG hoặc JPG."
        if (evidence.bytes.isEmpty()) return "Tệp ảnh trống."
        if (evidence.bytes.size > EVIDENCE_MAX_BYTES) return "Ảnh lớn hơn 5 MB. Hãy chụp lại hoặc nén ảnh."
        return null
    }

    fun validateStep(step: Int, draft: ReportDraft): Map<ReportField, String> {
        val errors = linkedMapOf<ReportField, String>()
        when (step) {
            0 -> {
                if (draft.targetValue.trim().isEmpty()) {
                    errors[ReportField.TARGET_VALUE] = "Hãy nhập thông tin đối tượng."
                } else if (normalizeTarget(draft.targetType, draft.targetValue) == null) {
                    errors[ReportField.TARGET_VALUE] = targetError(draft.targetType)
                }
            }
            1 -> {
                if (draft.incident == null) {
                    errors[ReportField.INCIDENT] = "Hãy chọn loại lừa đảo."
                }
                val length = descriptionLength(draft.description)
                if (length < DESC_MIN) {
                    errors[ReportField.DESCRIPTION] = "Mô tả ít nhất $DESC_MIN ký tự để kiểm duyệt viên hiểu sự việc."
                } else if (length > DESC_MAX) {
                    errors[ReportField.DESCRIPTION] = "Mô tả tối đa 2.000 ký tự."
                }
            }
            2 -> {
                checkEvidence(draft.evidence)?.let { errors[ReportField.EVIDENCE] = it }
                if (!draft.agreed) {
                    errors[ReportField.AGREED] = "Hãy xác nhận thông tin là đúng sự thật."
                }
            }
        }
        return errors
    }

    fun firstInvalidStep(draft: ReportDraft): Pair<Int, Map<ReportField, String>>? {
        for (step in 0..2) {
            val errors = validateStep(step, draft)
            if (errors.isNotEmpty()) return step to errors
        }
        return null
    }

    private fun targetError(type: ReportTargetType): String = when (type) {
        ReportTargetType.BANK_ACCOUNT -> "Số tài khoản chỉ gồm chữ số, dài từ 6 đến 19 số."
        ReportTargetType.PHONE_NUMBER -> "Số điện thoại phải có 10 hoặc 11 chữ số, bắt đầu bằng 0 hoặc +84."
        ReportTargetType.DOMAIN -> "Tên miền chưa đúng, ví dụ: tenmien.com"
        ReportTargetType.SOCIAL_PROFILE -> "Nhập đường dẫn hoặc tên tài khoản, không chứa khoảng trắng."
    }
}
