package vn.edu.hcmus.smartguard.domain

object PlainLanguage {
    const val SCAM_SIGN = "Có dấu hiệu lừa đảo"

    private val THREATS = mapOf(
        "FAKE_BANK" to "giả mạo ngân hàng hoặc ví điện tử",
        "PHISHING" to "trang dụ nhập thông tin cá nhân",
        "SOCIAL_ENGINEERING" to "trang dụ nhập thông tin cá nhân",
        "MALWARE" to "phát tán phần mềm độc hại",
        "UNWANTED_SOFTWARE" to "phát tán phần mềm độc hại",
        "MALWARE_APK_DROP" to "dụ cài ứng dụng ngoài cửa hàng",
        "SUSPICIOUS_TLD" to "đuôi tên miền thường gặp ở trang lừa đảo"
    )
    private val TACTICS = mapOf(
        "URGENCY" to "Hối thúc, tạo khan hiếm giả",
        "DEPOSIT" to "Đòi chuyển cọc hoặc phí trước",
        "COMMISSION" to "Mồi việc nhẹ lương cao, hoa hồng",
        "AUTHORITY" to "Mạo danh công an, tòa án"
    )
    private val WORDS = mapOf(
        "SAFE" to "An toàn",
        "CAUTION" to "Thận trọng",
        "HIGH_RISK" to "Nguy cơ cao",
        "CRITICAL" to "Nguy hiểm"
    ) + THREATS

    private val WHITESPACE = Regex("\\s+")
    private val ML_LABEL = Regex("^ML:\\s*(.*?)(?:\\s*\\(\\d+%\\))?$")
    private val IMAGE_DISTANCE = Regex("\\s*\\(Hamming distance: \\d+\\)", RegexOption.IGNORE_CASE)
    private val ENTITY_PREFIX = Regex("^Thực thể\\s+(?=\\S+:)")
    private val CODE_IN_PARENTHESES = Regex("\\s*\\(([A-Z][A-Z0-9_]+)\\)")
    private val CODE = Regex("(?<![\\p{L}\\d_/.-])[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*(?![\\p{L}\\d_/-])")

    fun clean(text: String?): String {
        val plain = text.orEmpty().replace(WHITESPACE, " ").trim()
            .replace(ML_LABEL) { it.groupValues[1] }
            .replace(IMAGE_DISTANCE, "")
            .replace(ENTITY_PREFIX, "")
            .replace(CODE_IN_PARENTHESES) { match ->
                val code = match.groupValues[1]
                WORDS[code]?.let { " ($it)" } ?: if ('_' in code) "" else match.value
            }
        if (CODE.matches(plain)) {
            WORDS[plain]?.let { return it.replaceFirstChar(Char::uppercase) }
            if ('_' in plain) return SCAM_SIGN
        }
        return plain
            .replace(CODE) { WORDS[it.value] ?: if ('_' in it.value) "dấu hiệu lừa đảo" else it.value }
            .trim()
    }

    fun describeThreat(code: String?, brand: String?, malicious: Boolean): String {
        val threat = code.orEmpty().trim()
        val target = brand.orEmpty().trim()
        return when {
            malicious && target.isNotEmpty() -> "Giả mạo trang chính thức của $target."
            threat in THREATS -> THREATS.getValue(threat).replaceFirstChar { it.uppercase() } + "."
            malicious || threat.isNotEmpty() -> "$SCAM_SIGN."
            else -> ""
        }
    }

    fun tactics(codes: List<String?>?): List<String> =
        codes.orEmpty().filterNotNull().map(String::trim).filter { it.isNotEmpty() }
            .map { TACTICS[it] ?: SCAM_SIGN }
            .distinct()
}
