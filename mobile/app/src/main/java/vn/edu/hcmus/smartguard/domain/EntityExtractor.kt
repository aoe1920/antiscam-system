package vn.edu.hcmus.smartguard.domain

import java.text.Normalizer

object EntityExtractor {

    private val PHONE_REGEX =
        Regex("(?<![\\d+])(?:(?:\\+|00)84\\)?[ .-]?(?:\\(0\\)[ .-]?|0)?|0)[35789](?:\\)?[ .-]?\\d){8}(?!\\d)")
    private val URL_REGEX = Regex("https?://[^\\s<>\"'()\\[\\]{}“”‘’]+", RegexOption.IGNORE_CASE)
    private val URL_TRAILING_PUNCTUATION = charArrayOf('.', ',', ';', ':', '!', '?')
    private val NON_BREAKING_SPACE = Regex("[\\u00A0\\u202F]")
    private val SCHEME_PREFIX = Regex("^https?://", RegexOption.IGNORE_CASE)
    private val HOTLINE_REGEX = Regex("^1[89]00\\d{4}(?:\\d{2})?$")
    private val HAS_LETTER = Regex("[\\p{L}]")
    private val HAS_DIGIT_OR_DASH = Regex("[\\d-]")
    private val BARE_HOST_LABEL = "[^\\W_](?:[\\w-]{0,61}[^\\W_])?"
    private val BARE_TLDS =
        "com|vn|net|org|info|biz|xyz|icu|cfd|sbs|cyou|buzz|monster|" +
            "top|click|shop|site|online|store|app|live|link|vip|work|fun|rest|cam|loan|me|io|co|cc|pw|tk|ml|ga|cf|ly|gl|page"
    private val BARE_DOMAIN_REGEX = Regex(
        "(?<![\\w@./])(?<!\\w-)((?:$BARE_HOST_LABEL\\.){1,8})($BARE_TLDS)(?::\\d{2,5})?([/?#][^\\s<>\"'()\\[\\]{}“”‘’]*)?(?![\\w@]|-\\w)(?!\\.\\w)",
        RegexOption.IGNORE_CASE
    )
    private val SHORT_LINKS = setOf(
        "bit.ly", "bitly.com", "bom.so", "buff.ly", "cutt.ly", "gg.gg", "goo.gl", "is.gd", "j.mp",
        "lnkd.in", "ow.ly", "rb.gy", "rebrand.ly", "s.id", "shorturl.asia", "shorturl.at", "t.co",
        "t.ly", "tiny.cc", "tinyurl.com", "v.gd"
    )
    private val UNAMBIGUOUS_TLDS = setOf(
        "com", "vn", "net", "org", "info", "biz", "xyz", "icu", "cfd", "sbs", "cyou", "buzz", "monster",
        "ly", "gl", "page"
    )
    private val SENTENCE_WORD_TLDS = setOf("shop", "app", "link", "me", "co", "cam", "tk", "ga", "cf")
    private val INNER_SUFFIXES = setOf("com", "vn", "net", "org", "gov", "edu")
    private val PROTECTED_BRANDS = setOf(
        "abbank", "acb", "agribank", "baohiemxahoi", "baovietbank", "bidv", "bocongan", "cakebank",
        "chinhphu", "dichvucong", "dienmayxanh", "etax", "evn", "eximbank", "fptshop", "ghtk",
        "giaohangnhanh", "giaohangtietkiem", "hdbank", "jtexpress", "kienlongbank", "lazada", "lpbank",
        "mbbank", "mobifone", "momo", "msb", "namabank", "napas", "ocb", "pvcombank", "sacombank",
        "seabank", "sendo", "shb", "shinhanbank", "shopee", "shopeepay", "techcombank", "telegram",
        "thegioididong", "thuedientu", "tiki", "timo", "tinnhiemmang", "tnex", "tpbank", "vcb", "vib",
        "vietcombank", "vietinbank", "vietjetair", "vietnamairlines", "vietnampost", "vietqr", "viettel",
        "viettelmoney", "viettelpost", "vinaphone", "vneid", "vnpay", "vnptmoney", "vpbank", "vssid",
        "zalo", "zalopay"
    )
    private const val MAX_BARE_LINKS = 10
    private val VERSION_PREFIX = Regex("(?<![\\p{L}\\d])v\\d+\\.\\d+$", RegexOption.IGNORE_CASE)
    private val EMAIL_TAIL = Regex("@[A-Za-z0-9.-]+$")
    private val DOT_RUN = Regex("\\.{2,}")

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
            "\\d{4}([ .-])\\d{4}(?:\\3\\d{4})*\\3\\d{1,2}(?![ .-]?\\d))(?!\\s*l[àa]\\s*(?:m[ãa]|otp))"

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

        val seenUrls = linkedSetOf<String>()
        val urls = mutableListOf<String>()
        val maskedRanges = mutableListOf<IntRange>()

        for (match in URL_REGEX.findAll(text)) {
            val cleaned = match.value.trimEnd(*URL_TRAILING_PUNCTUATION)
            if (cleaned.substringAfter("://").isEmpty()) continue
            maskedRanges += match.range.first until (match.range.first + cleaned.length)
            val key = canonicalUrlKey(cleaned)
            if (seenUrls.add(key)) urls += cleaned
        }

        // Replace dotted runs safely before scanning bare domains to prevent backtracking on huge inputs.
        val bareRanges = findBareLinks(text, maskedRanges)
        var bareCount = 0
        for ((range, bareUrl) in bareRanges) {
            if (bareCount >= MAX_BARE_LINKS) break
            maskedRanges += range
            val key = canonicalUrlKey(bareUrl)
            if (seenUrls.add(key)) {
                urls += bareUrl
                bareCount += 1
            } else {
                bareCount += 1
            }
        }

        val textWithoutUrls = maskRanges(text, maskedRanges)
        val accounts = (ACCOUNT_REGEX.findAll(textWithoutUrls) + NEXT_LINE_ACCOUNT_REGEX.findAll(textWithoutUrls))
            .filter { closestLabelIsAccount(it.value) && !contextSaysOtherwise(textWithoutUrls, it) }
            .mapNotNull { AccountNumber.parse(it.groupValues[1])?.let { parsed -> it to parsed } }
            .filter { (match, parsed) ->
                PhoneValidator.normalize(parsed) !in phones &&
                    (EXPLICIT_ACCOUNT_LABEL.containsMatchIn(match.value) || !HOTLINE_REGEX.matches(parsed))
            }
            .map { it.second }
            .toSet()

        val entities = mutableListOf<Pair<String, String>>()
        phones.forEach { entities.add("phone_number" to it) }
        accounts.forEach { entities.add("bank_account" to it) }
        urls.forEach { entities.add("domain" to it) }
        return entities
    }

    private fun canonicalUrlKey(url: String): String =
        url.replace(SCHEME_PREFIX, "").trimEnd(*URL_TRAILING_PUNCTUATION).lowercase()

    private fun findBareLinks(text: String, alreadyMasked: List<IntRange>): List<Pair<IntRange, String>> {
        if ('.' !in text) return emptyList()
        val results = mutableListOf<Pair<IntRange, String>>()
        val sanitized = if (DOT_RUN.containsMatchIn(text)) {
            buildString(text.length) {
                var i = 0
                while (i < text.length) {
                    if (text[i] == '.' && i + 1 < text.length && text[i + 1] == '.') {
                        while (i < text.length && text[i] == '.') {
                            append(' ')
                            i++
                        }
                    } else {
                        append(text[i])
                        i++
                    }
                }
            }
        } else {
            text
        }
        val scanText = if (alreadyMasked.isEmpty()) sanitized else maskRanges(sanitized, alreadyMasked)
        for (match in BARE_DOMAIN_REGEX.findAll(scanText)) {
            val cleaned = match.value.trimEnd(*URL_TRAILING_PUNCTUATION)
            val end = match.range.first + cleaned.length
            val prefix = match.groupValues[1]
            val tld = match.groupValues[2]
            val host = "$prefix$tld"
            val path = cleaned.substring(host.length).substringBefore(':').takeIf {
                it.startsWith("/") || it.startsWith("?") || it.startsWith("#")
            }.orEmpty()
            val before = if (match.range.first > 0) scanText.substring(maxOf(0, match.range.first - 32), match.range.first) else ""
            if (EMAIL_TAIL.containsMatchIn(before) || VERSION_PREFIX.containsMatchIn(host)) continue
            if (!isLinkWithoutScheme(host, tld, path)) continue
            results += (match.range.first until end) to cleaned
            if (results.size >= MAX_BARE_LINKS * 2) break
        }
        return results
    }

    private fun isLinkWithoutScheme(host: String, tld: String, path: String): Boolean {
        val lowerHost = host.lowercase().trimEnd('.')
        val lowerTld = tld.lowercase()
        val labels = lowerHost.split('.')
        if (labels.size < 2) return false
        if (!HAS_LETTER.containsMatchIn(labels.last())) return false
        if (lowerHost in SHORT_LINKS && path.length >= 2) return true
        if (lowerTld in UNAMBIGUOUS_TLDS || HAS_DIGIT_OR_DASH.containsMatchIn(lowerHost) || path.length >= 2) {
            return true
        }
        val isUniformCase = tld == tld.lowercase() || (tld == tld.uppercase() && host == host.uppercase())
        if (!isUniformCase) return false
        val inner = labels.subList(1, labels.size - 1)
        if (labels.last() !in INNER_SUFFIXES && inner.any { it in INNER_SUFFIXES }) return true
        if (lowerTld in SENTENCE_WORD_TLDS) return false
        if (labels.size >= 2 && labels.last().length >= 4) return true
        return PROTECTED_BRANDS.any { brand -> brandMatchesHost(brand, lowerHost) }
    }

    private fun brandMatchesHost(brand: String, lowerHost: String): Boolean {
        val stem = lowerHost.substringBeforeLast('.')
        return Regex("(?<![a-z0-9])$brand(?![a-z0-9])").containsMatchIn(stem) ||
            stem.replace("-", "").contains(brand)
    }

    private fun maskRanges(text: String, ranges: List<IntRange>): String {
        if (ranges.isEmpty()) return text
        val chars = text.toCharArray()
        for (range in ranges) {
            val from = range.first.coerceIn(0, chars.size)
            val to = (range.last + 1).coerceIn(from, chars.size)
            for (i in from until to) chars[i] = ' '
        }
        return String(chars)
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
