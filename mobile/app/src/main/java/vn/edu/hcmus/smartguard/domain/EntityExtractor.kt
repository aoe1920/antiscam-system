package vn.edu.hcmus.smartguard.domain

object EntityExtractor {
    // Bắt cả SĐT viết liền và có dấu cách/chấm/gạch: 0912345678, 0912 345 678, 0912.345.678, +84 912-345-678
    private val PHONE_REGEX = Regex("(?<![\\d+])(?:\\+84[ .-]?|0)[35789](?:[ .-]?\\d){8}(?![\\d])")
    private val URL_REGEX = Regex("https?://[^\\s<>\"'()\\[\\]{}“”‘’]+")
    private val URL_TRAILING_PUNCTUATION = charArrayOf('.', ',', ';', ':', '!', '?')
    private val ACCOUNT_REGEX = Regex(
        "(?i)(?:\\bstk\\b|\\btk\\b|\\bck\\b|s[ốo]\\s*t[àa]i\\s*kho[ảa]n|t[àa]i\\s*kho[ảa]n|chuy[ểe]n\\s*kho[ảa]n|" +
            "ng[âa]n\\s*h[àa]ng|vietcombank|vcb|mbbank|techcombank|tcb|bidv|vietinbank|agribank|acb|tpbank|vpbank|sacombank|momo)" +
            "[^\\d\\n]{0,30}(\\d{8,16})(?![\\d])"
    )

    fun extractIdentifiersOnly(rawText: String): List<Pair<String, String>> {
        val phones = PHONE_REGEX.findAll(rawText)
            .map { PhoneValidator.normalize(it.value) }
            .filter { PhoneValidator.isValid(it) }
            .toSet()
        val accounts = ACCOUNT_REGEX.findAll(rawText)
            .mapNotNull { it.groupValues.getOrNull(1) }
            .filter { it !in phones }
            .toSet()
        val urls = URL_REGEX.findAll(rawText)
            .map { it.value.trimEnd(*URL_TRAILING_PUNCTUATION) }
            .filter { it.substringAfter("://").isNotEmpty() }
            .toSet()

        val entities = mutableListOf<Pair<String, String>>()
        phones.forEach { entities.add("phone_number" to it) }
        accounts.forEach { entities.add("bank_account" to it) }
        urls.forEach { entities.add("domain" to it) }
        return entities
    }
}
