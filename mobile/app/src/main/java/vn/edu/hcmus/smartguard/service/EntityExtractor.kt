package vn.edu.hcmus.smartguard.service

object EntityExtractor {
    private val PHONE_REGEX = Regex("(?<![\\d])(?:0|\\+84)(?:3|5|7|8|9)\\d{8}(?![\\d])")
    private val URL_REGEX = Regex("https?://[^\\s<>\"')]+")
    private val ACCOUNT_REGEX = Regex(
        "(?i)(?:\\bstk\\b|\\btk\\b|\\bck\\b|s[ốo]\\s*t[àa]i\\s*kho[ảa]n|t[àa]i\\s*kho[ảa]n|chuy[ểe]n\\s*kho[ảa]n|" +
            "ng[âa]n\\s*h[àa]ng|vietcombank|vcb|mbbank|techcombank|tcb|bidv|vietinbank|agribank|acb|tpbank|vpbank|sacombank|momo)" +
            "[^\\d\\n]{0,30}(\\d{8,16})(?![\\d])"
    )

    fun extractIdentifiersOnly(rawText: String): List<Pair<String, String>> {
        val phones = PHONE_REGEX.findAll(rawText).map { it.value.replace("+84", "0") }.toSet()
        val accounts = ACCOUNT_REGEX.findAll(rawText)
            .mapNotNull { it.groupValues.getOrNull(1) }
            .filter { it !in phones }
            .toSet()
        val urls = URL_REGEX.findAll(rawText).map { it.value }.toSet()

        val entities = mutableListOf<Pair<String, String>>()
        phones.forEach { entities.add("phone_number" to it) }
        accounts.forEach { entities.add("bank_account" to it) }
        urls.forEach { entities.add("domain" to it) }
        return entities
    }
}
