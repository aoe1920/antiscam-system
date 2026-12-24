package vn.edu.hcmus.smartguard.domain

import java.text.Normalizer

object EntityExtractor {

    private val PHONE_REGEX =
        Regex("(?<![\\d+])(?:(?:\\+|00)84\\)?[ .-]?(?:\\(0\\)[ .-]?|0)?|0)[35789](?:\\)?[ .-]?\\d){8}(?!\\d)")
    private val URL_REGEX = Regex("https?://[^\\s<>\"'()\\[\\]{}“”‘’]+", RegexOption.IGNORE_CASE)
    private val URL_TRAILING_PUNCTUATION = charArrayOf('.', ',', ';', ':', '!', '?')
    private val NON_BREAKING_SPACE = Regex("[\\u00A0\\u202F]")

    private const val EXPLICIT_ACCOUNT_WORDS = "\\bstk(?![\\p{L}_])|s[ốo]\\s*(?:tk(?![\\p{L}_])|t[àa]i\\s*kho[ảa]n)"
    private const val ACCOUNT_WORDS =
        "$EXPLICIT_ACCOUNT_WORDS|\\b(?:tk|ck)(?![\\p{L}_])|t[àa]i\\s*kho[ảa]n|chuy[ểe]n\\s*kho[ảa]n"
    private const val BANK_NAMES =
        "(?<![\\p{L}_])(?:ng[âa]n\\s*h[àa]ng|vietcombank|(?:vcb|tcb|acb)(?:b?ank)?|mbbank|techcombank|bidv|vietinbank|" +
            "agribank|tpbank|vpbank|sacombank|momo)(?![\\p{L}_])"
    private const val OTHER_NUMBER_WORDS =
        "[đd][ơo]n\\s*h[àa]ng|(?:m[ãa]|v[ậa]n|h(?:óa|oá|oa))\\s*[đd][ơo]n|m[ãa]\\s*(?:giao\\s*d[ịi]ch|gd)|h[ợo]p\\s*[đd][ồo]ng|" +
            "otp|m[ãa]\\s*x[áa]c\\s*(?:th[ựu]c|nh[ậa]n)|cccd|cmnd|hotline|t[ổo]ng\\s*[đd][àa]i"
    private const val NUMBER =
        "(?<!\\+)(\\d{8,16}(?!\\d)|\\d{3,7}([ .-])\\d{3,7}(?:\\2\\d{3,7})*(?![ .-]?\\d)|" +
            "\\d{4}([ .-])\\d{4}(?:\\3\\d{4})+\\3\\d{1,2}(?![ .-]?\\d))(?!\\s*l[àa]\\s*(?:m[ãa]|otp))"

    private val ACCOUNT_REGEX = Regex("(?:$ACCOUNT_WORDS|$BANK_NAMES)[^\\d\\n]{0,30}$NUMBER", RegexOption.IGNORE_CASE)
    private val NEXT_LINE_ACCOUNT_REGEX =
        Regex("(?:$ACCOUNT_WORDS)[ \\t\\r]*(?:[:-][ \\t\\r]*)?\\n[ \\t•*-]*$NUMBER", RegexOption.IGNORE_CASE)
    private val EXPLICIT_ACCOUNT_LABEL = Regex(EXPLICIT_ACCOUNT_WORDS, RegexOption.IGNORE_CASE)
    private val ACCOUNT_LABEL = Regex("$ACCOUNT_WORDS|$BANK_NAMES", RegexOption.IGNORE_CASE)
    private val OTHER_LABEL = Regex(OTHER_NUMBER_WORDS, RegexOption.IGNORE_CASE)

    private const val CONTEXT_CHARS = 60
    private const val OTP_MAX_DIGITS = 8
    private const val AMOUNT_MAX_DIGITS = 12
    private val ID_CARD_DIGITS = setOf(9, 12)
    private val CODE_WORD =
        Regex("\\b(?:otp|m[ãa]|code|pin|passcode|password)(?![\\p{L}_])|m[ậa]t\\s*kh[ẩa]u", RegexOption.IGNORE_CASE)
    private val ID_CARD_WORD = Regex("cccd|cmnd|c[ăa]n\\s*c[ưu][ớo]c|ch[ứu]ng\\s*minh", RegexOption.IGNORE_CASE)
    private val CURRENCY_SUFFIX = Regex("^(?:\\s*(?:vn[đd]|[đd][ồo]ng)|[đd])(?!\\p{L})", RegexOption.IGNORE_CASE)

    fun extractIdentifiersOnly(rawText: String): List<Pair<String, String>> {
        val text = Normalizer.normalize(rawText, Normalizer.Form.NFC).replace(NON_BREAKING_SPACE, " ")
        val phones = PHONE_REGEX.findAll(text)
            .map { PhoneValidator.normalize(it.value) }
            .filter { PhoneValidator.isValid(it) }
            .toSet()
        val textWithoutUrls = text.replace(URL_REGEX, " ")
        val accounts = (ACCOUNT_REGEX.findAll(textWithoutUrls) + NEXT_LINE_ACCOUNT_REGEX.findAll(textWithoutUrls))
            .filter { closestLabelIsAccount(it.value) && !contextSaysOtherwise(textWithoutUrls, it) }
            .mapNotNull { AccountNumber.parse(it.groupValues[1]) }
            .filter { PhoneValidator.normalize(it) !in phones }
            .toSet()
        val urls = URL_REGEX.findAll(text)
            .map { it.value.trimEnd(*URL_TRAILING_PUNCTUATION) }
            .filter { it.substringAfter("://").isNotEmpty() }
            .toSet()

        val entities = mutableListOf<Pair<String, String>>()
        phones.forEach { entities.add("phone_number" to it) }
        accounts.forEach { entities.add("bank_account" to it) }
        urls.forEach { entities.add("domain" to it) }
        return entities
    }

    private fun closestLabelIsAccount(match: String): Boolean {
        val other = OTHER_LABEL.findAll(match).lastOrNull() ?: return true
        return ACCOUNT_LABEL.findAll(match).last().range.last > other.range.last
    }

    private fun contextSaysOtherwise(text: String, match: MatchResult): Boolean {
        if (EXPLICIT_ACCOUNT_LABEL.containsMatchIn(match.value)) return false
        val number = match.groupValues[1]
        val before = text.substring(maxOf(match.range.first - CONTEXT_CHARS, 0), match.range.first).substringAfterLast('\n') +
            match.value.removeSuffix(number)
        val after = text.substring(match.range.last + 1, minOf(match.range.last + 1 + CONTEXT_CHARS, text.length)).substringBefore('\n')
        val digits = number.count { it.isDigit() }
        return digits <= AMOUNT_MAX_DIGITS && CURRENCY_SUFFIX.containsMatchIn(after) ||
            digits == OTP_MAX_DIGITS && (CODE_WORD.containsMatchIn(before) || CODE_WORD.containsMatchIn(after)) ||
            digits in ID_CARD_DIGITS && ID_CARD_WORD.containsMatchIn(before.takeLastWhile { !it.isDigit() })
    }
}
