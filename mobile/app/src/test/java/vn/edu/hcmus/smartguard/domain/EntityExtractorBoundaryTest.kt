package vn.edu.hcmus.smartguard.domain

import java.text.Normalizer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EntityExtractorBoundaryTest {
    private fun extract(text: String) = EntityExtractor.extractIdentifiersOnly(text)
    private fun values(text: String, type: String) = extract(text).filter { it.first == type }.map { it.second }
    private fun accounts(text: String) = values(text, "bank_account")
    private fun phones(text: String) = values(text, "phone_number")
    private fun urls(text: String) = values(text, "domain")

    @Test
    fun accountLengthBoundaryIsEightToSixteenDigits() {
        for (length in 1..20) {
            val number = "19001234567890123456".take(length)
            val expected = if (length in 8..16) listOf(number) else emptyList()
            assertEquals("length=$length", expected, accounts("STK $number"))
        }
    }

    @Test
    fun accountMayBeAtMostThirtyCharactersAfterTheKeyword() {
        for (gap in listOf(1, 2, 29, 30)) {
            val filler = " " + "x".repeat(gap - 1)
            assertEquals("gap=$gap", listOf("19001234567890"), accounts("STK${filler}19001234567890"))
        }
        for (gap in listOf(31, 32, 100)) {
            val filler = " " + "x".repeat(gap - 1)
            assertEquals("gap=$gap", emptyList<String>(), accounts("STK${filler}19001234567890"))
        }
    }

    @Test
    fun otherDigitsBetweenKeywordAndAccountBreakTheLink() {
        assertEquals(emptyList<String>(), accounts("STK so 2 la 19001234567890"))
    }

    @Test
    fun everySupportedKeywordIntroducesAnAccount() {
        val keywords = listOf(
            "stk", "STK", "Stk", "tk", "TK", "ck", "CK", "số tài khoản", "so tai khoan", "sốtàikhoản", "tài khoản",
            "tai khoan", "chuyển khoản", "chuyen khoan", "ngân hàng", "ngan hang", "vietcombank", "Vietcombank", "VCB",
            "mbbank", "MBBank", "techcombank", "TCB", "BIDV", "VietinBank", "Agribank", "ACB", "TPBank", "VPBank",
            "Sacombank", "MoMo"
        )
        for (keyword in keywords) {
            assertEquals("keyword=$keyword", listOf("19001234567890"), accounts("$keyword: 19001234567890"))
        }
    }

    @Test
    fun shortKeywordsInsideOtherWordsAreIgnored() {
        for (word in listOf("stkx", "xstk", "tkb", "số tkb", "atk", "check", "ckd")) {
            assertEquals("word=$word", emptyList<String>(), accounts("$word 19001234567890"))
        }
    }

    @Test
    fun severalAccountsAreAllReportedOnce() {
        val text = "STK 19001234567890, TK 12345678, stk 19001234567890"
        assertEquals(listOf("19001234567890", "12345678"), accounts(text))
    }

    @Test
    fun phoneLengthBoundaryIsTenDigits() {
        for (length in 1..14) {
            val number = "09123456789012".take(length)
            val expected = if (length == 10) listOf(number) else emptyList()
            assertEquals("length=$length", expected, phones("goi $number nhe"))
        }
    }

    @Test
    fun phonePrefixBoundary() {
        for (digit in '0'..'9') {
            val expected = if (digit in "35789") listOf("0${digit}12345678") else emptyList()
            assertEquals("prefix=0$digit", expected, phones("0${digit}12345678"))
            assertEquals("prefix=+84$digit", expected, phones("+84${digit}12345678"))
        }
    }

    @Test
    fun phoneGluedToOtherDigitsOrPlusIsIgnored() {
        for (text in listOf("10912345678", "09123456781", "+0912345678", "+10912345678", "+849123456789")) {
            assertEquals("text=$text", emptyList<String>(), phones(text))
        }
    }

    @Test
    fun phoneNextToTextOrPunctuationIsStillFound() {
        for (text in listOf("0912345678", "sdt0912345678", "0912345678nhe", "(0912345678)", "0912345678.", "SDT:0912345678,", "\n0912345678\n")) {
            assertEquals("text=$text", listOf("0912345678"), phones(text))
        }
    }

    @Test
    fun onlyOneSeparatorIsAllowedBetweenPhoneDigits() {
        assertEquals(listOf("0912345678"), phones("0-9-1-2-3-4-5-6-7-8".replaceFirst("0-9", "09")))
        assertEquals(emptyList<String>(), phones("0912  345 678"))
        assertEquals(emptyList<String>(), phones("0912/345/678"))
    }

    @Test
    fun differentFormatsOfOnePhoneAreReportedOnce() {
        assertEquals(listOf("0912345678"), phones("+84912345678 0912345678 0912.345.678 +84 912 345 678"))
    }

    @Test
    fun accountEqualToAPhoneInTheSameTextIsReportedAsPhoneOnly() {
        val result = extract("SDT 0912345678, STK 0912345678 va STK 19001234567890")
        assertEquals(listOf("phone_number" to "0912345678", "bank_account" to "19001234567890"), result)
    }

    @Test
    fun trailingPunctuationIsRemovedFromUrls() {
        for (tail in listOf(".", ",", ";", ":", "!", "?", "...", "?!", ".,;:!?")) {
            assertEquals("tail=$tail", listOf("https://vcb.top/a"), urls("xem https://vcb.top/a$tail"))
        }
    }

    @Test
    fun urlStopsAtSpacesQuotesAndBrackets() {
        for (end in listOf(" ", "\n", "\t", "\"", "'", "<", ">", "(", ")", "[", "]", "{", "}", "“", "”", "‘", "’")) {
            assertEquals("end=$end", listOf("https://vcb.top/a"), urls("https://vcb.top/a${end}sau"))
        }
    }

    @Test
    fun urlWithoutAHostIsIgnored() {
        for (text in listOf("https://", "http://", "https://.", "https://?!", "https:/", "ftp://")) {
            assertEquals("text=$text", emptyList<String>(), urls(text))
        }
        assertEquals(listOf("vcb.top"), urls("https:// vcb.top"))
    }

    @Test
    fun shortestAndQueryUrlsAreKeptWhole() {
        for (url in listOf("http://a", "https://a.b", "https://a.b/?x=1&y=2#z", "https://a.b:8080/c", "https://a.b/c%20d", "https://xn--vcb-abc.top")) {
            assertEquals(listOf(url), urls("xem $url nhe"))
        }
    }

    @Test
    fun duplicatedUrlsAreReportedOnce() {
        assertEquals(listOf("https://a.top", "https://b.top"), urls("https://a.top https://b.top https://a.top."))
    }

    @Test
    fun resultsAreOrderedPhonesThenAccountsThenUrls() {
        val result = extract("https://a.top STK 19001234567890 goi 0912345678")
        assertEquals(listOf("phone_number", "bank_account", "domain"), result.map { it.first })
    }

    @Test
    fun blankOrHarmlessTextGivesNothing() {
        for (text in listOf("", " ", "\n", "STK", "STK:", "chuyển khoản nhé", "0", "+84", "Ma don hang 882910456721 da giao")) {
            assertTrue("text='$text'", extract(text).isEmpty())
        }
    }

    @Test(timeout = 5_000)
    fun hugeTextIsProcessedQuickly() {
        for (unit in listOf("a", "0", "stk ", "0 9 ", "https:", "chuyen khoan ")) {
            assertTrue("unit='$unit'", extract(unit.repeat(100_000 / unit.length)).isEmpty())
        }
        for (label in listOf("stk", "stk:", "tài khoản -")) {
            assertTrue("label='$label'", extract(label + " ".repeat(100_000)).isEmpty())
        }
        val found = extract("a ".repeat(50_000) + "STK 19001234567890")
        assertEquals(listOf("bank_account" to "19001234567890"), found)
    }

    @Test
    fun keywordGluedToTheAccount() {
        for (text in listOf("STK19001234567890", "TK19001234567890", "CK19001234567890")) {
            assertEquals("text=$text", listOf("19001234567890"), accounts(text))
        }
    }

    @Test
    fun accountOnTheLineBelowTheKeyword() {
        for (text in listOf(
            "Số tài khoản:\n19001234567890", "STK\n19001234567890", "stk -\n  19001234567890",
            "Tài khoản: \r\n• 1900 1234 567 890", "CK:\n* 19001234567890"
        )) {
            assertEquals("text=$text", listOf("19001234567890"), accounts(text))
        }
    }

    @Test
    fun nextLineIsUsedOnlyWhenTheKeywordEndsItsLineAndIsNotABankName() {
        for (text in listOf(
            "Vietcombank\n19001234567890", "VCB:\n12345678", "Tài khoản của bạn bị khóa\n20241214123456",
            "Chuyển khoản thành công\nMã giao dịch 20241214123456", "STK\n\n19001234567890", "STK\nNguyen Van A 19001234567890"
        )) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
    }

    @Test
    fun accountWrittenInGroups() {
        for (text in listOf(
            "STK 1900 1234 567 890", "STK 1900.1234.567.890", "STK 1900-1234-567-890", "STK1900 1234 567 890",
            "STK 1900 1234 567 890, chuyen 500k", "STK 1900 1234 567 890 VCB", "STK 1900 1234 567 890."
        )) {
            assertEquals("text=$text", listOf("19001234567890"), accounts(text))
        }
        assertEquals(listOf("101234567890"), accounts("STK: 101 234 567 890"))
    }

    @Test
    fun groupedAccountBoundaries() {
        assertEquals(listOf("12345678"), accounts("STK 1234 5678"))
        assertEquals(listOf("1234567890123456"), accounts("STK 1234 5678 9012 3456"))
        for (text in listOf("STK 123 4567", "STK 1234 5678 9012 34567", "STK 12 345 678 901", "STK 1234 5678 9 0", "STK 1234 567 89", "STK 1900 1234-567 890", "STK 1900  1234567", "STK 1900 1234 567 890 500k")) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
    }

    @Test
    fun plainAccountIsNotGluedToTheAmountAfterIt() {
        for (text in listOf("STK 19001234567890 500000", "STK 19001234567890 500.000d", "STK 19001234567890-500000")) {
            assertEquals("text=$text", listOf("19001234567890"), accounts(text))
        }
    }

    @Test
    fun amountsAndDatesAreNotAccounts() {
        for (text in listOf(
            "Chuyển khoản 50.000.000đ", "Chuyển khoản 150.000.000 VND", "Chuyển khoản 150 000 000 VND", "Số dư TK: 152.345.678 VND",
            "TK 22-12-2026 nhận 500.000đ", "CK ngày 22 12 2026", "TK 1900***7890 GD -50,000,000 VND 22-12-2026 10:30"
        )) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
    }

    @Test
    fun otpIsNeverReportedBecauseItWouldBeSentToTheServer() {
        for (text in listOf(
            "VCB: mã OTP 12345678, không chia sẻ cho ai", "Vietcombank: Ma xac thuc 12345678", "BIDV mã xác nhận: 12345678",
            "TK của bạn: OTP là 12345678", "Vietcombank: 12345678 là mã OTP của bạn", "TCB 12345678 la ma xac thuc",
            "MoMo: 12345678 là OTP", "Vietcombank\n12345678 là mã OTP của bạn", "STK:\n12345678 là mã OTP", "STK:\n12345678 là OTP",
            "TCB OTP: 1234567890", "Vietcombank: Mã xác thực 1234567890", "BIDV mã xác nhận 1234567890"
        )) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
    }

    @Test
    fun closestLabelDecidesWhatTheNumberIs() {
        for (text in listOf(
            "Thanh toán qua MoMo, mã đơn 20241214123456", "MoMo đơn hàng 20241214123456 thành công", "BIDV: mã giao dịch 20241214123456",
            "VCB mã GD 20241214123456", "Ngân hàng: hợp đồng 20241214123456", "Vietcombank hotline 1900545413",
            "ACB tổng đài 1900545413", "chuyển khoản vận đơn 882910456721", "CK hóa đơn 882910456721", "TK CCCD 079206001234",
            "TK CMND 079206001", "VCB đơn hàng, TK: OTP 12345678",
            "VCB đơn hàng, TK: mã GD 20241214123456", "STK CCCD 079206001234", "STK CMND 079206001"
        )) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
        for (text in listOf(
            "Chuyển khoản tiền đơn hàng vào STK 19001234567890", "Đơn hàng 882910456721, chuyển khoản STK 19001234567890",
            "TK 19001234567890 giao dịch 500.000đ", "Tài khoản giao dịch: 19001234567890", "MoMo đơn hàng, ck 19001234567890",
            "STK 19001234567890 mã đơn 882910456721", "VCBank 19001234567890", "ACBBank: 19001234567890", "24/7VCB 19001234567890"
        )) {
            assertEquals("text=$text", listOf("19001234567890"), accounts(text))
        }
    }

    @Test
    fun urlSchemeIsCaseInsensitive() {
        for (url in listOf("Https://vcb.top/a", "HTTPS://vcb.top/a", "Http://vcb.top/a")) {
            assertEquals(listOf(url), urls("xem $url nhe"))
        }
    }

    @Test
    fun uppercaseVietnameseKeyword() {
        for (keyword in listOf("SỐ TÀI KHOẢN", "CHUYỂN KHOẢN", "NGÂN HÀNG")) {
            assertEquals("keyword=$keyword", listOf("19001234567890"), accounts("$keyword: 19001234567890"))
        }
        assertEquals(emptyList<String>(), accounts("NGÂN HÀNG: MÃ GIAO DỊCH 19001234567890"))
    }

    @Test
    fun plusCountryCodeAcceptsDotAndDashSeparators() {
        for (text in listOf("+84-912-345-678", "+84.912.345.678", "+84-912 345.678")) {
            assertEquals("text=$text", listOf("0912345678"), phones("Gọi $text ngay"))
        }
    }

    @Test
    fun compactVietnameseKeywordsIntroduceAnAccount() {
        for (keyword in listOf("chuyenkhoan", "chuyểnkhoản", "nganhang", "ngânhàng")) {
            assertEquals("keyword=$keyword", listOf("19001234567890"), accounts("$keyword: 19001234567890"))
        }
    }

    @Test
    fun vietnamIdNumbersAndRealisticScamMessage() {
        assertTrue(extract("CCCD 079090001234 đã xác nhận hồ sơ").isEmpty())
        val sms = "Thông báo khẩn: gọi +84-912.345.678, chuyển Vietcombank 19001234567890 hoặc bấm “https://vcb247-xacminh.top/login?id=1.”"
        assertEquals(
            listOf(
                "phone_number" to "0912345678",
                "bank_account" to "19001234567890",
                "domain" to "https://vcb247-xacminh.top/login?id=1"
            ),
            extract(sms)
        )
    }

    @Test
    fun plusCountryCodePhoneAfterAccountKeywordIsNotReportedAsBankAccount() {
        for (text in listOf("STK +84912345678", "MoMo +84912345678", "MoMo: +84 912 345 678", "STK:\n+84912345678")) {
            assertEquals("text=$text", listOf("phone_number" to "0912345678"), extract(text))
        }
    }

    @Test
    fun eightDigitCodeIsNotAnAccountWhenTheLineMentionsACode() {
        for (text in listOf(
            "Vietcombank gửi quý khách mã 12345678 để đăng nhập", "Ma xac nhan giao dich VCB: 12345678", "Mật khẩu một lần VCB 12345678",
            "Vietcombank code: 12345678", "BIDV: Mã kích hoạt 12345678", "VCB: 12345678 is your OTP", "VCB: 12345678 (mã OTP)",
            "Mã OTP chuyển khoản của bạn là 12345678", "VCB: Mã OTP chuyển khoản là 12345678", "Mã OTP chuyển khoản:\n12345678", "ACB 12345678 PIN"
        )) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
        for (text in listOf(
            "ACB 12345678 Nguyen Van A", "STK ACB 12345678, mã đơn 99", "Số TK 12345678 mã KH 99", "Mã OTP là 123456\nACB 12345678",
            "ACB 12345678\nMã KH 99", "ACB 12345678 shipping", "ACB 12345678 code_x"
        )) {
            assertEquals("text=$text", listOf("12345678"), accounts(text))
        }
        assertEquals(listOf("123456789"), accounts("Nhập mã rồi chuyển ACB 123456789"))
    }

    @Test
    fun identityNumberIsNotAnAccount() {
        for (id in listOf("079206001", "079206001234")) {
            for (text in listOf("Cập nhật CCCD cho tài khoản VCB: $id", "Cập nhật CMND tài khoản:\n$id", "Căn cước liên kết VCB $id", "Chung minh thu, ngan hang $id")) {
                assertEquals("text=$text", emptyList<String>(), accounts(text))
            }
            assertEquals(listOf(id), accounts("Gửi CCCD, STK: $id"))
            assertEquals(listOf(id), accounts("CCCD 079206009999 chuyển khoản VCB $id"))
        }
        for (number in listOf("17920600", "1792060012", "17920600123", "1792060012345")) {
            assertEquals(listOf(number), accounts("Cập nhật CCCD cho tài khoản VCB: $number"))
        }
    }

    @Test
    fun amountWithACurrencyIsNotAnAccount() {
        for (text in listOf(
            "Chuyển khoản 15000000đ thành công", "Chuyển khoản 15000000 VND", "Số dư TK: 152 345 678 VND", "TK nhận 10 500 500 vnđ",
            "CK 15000000 đồng", "Chuyển khoản 15000000đ/tháng", "ck 15000000\tDONG", "Chuyen khoan 15000000d", "VCB 123456789012 VND"
        )) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
        for (text in listOf("STK 19001234567890 VND", "TK 19001234567890 VND", "VCB 19001234567890 Đặng Văn A", "VCB 19001234567890\nĐ/c: Hà Nội", "TK 19001234567890 dong a bank")) {
            assertEquals("text=$text", listOf("19001234567890"), accounts(text))
        }
        assertEquals(listOf("123456789"), accounts("STK 123456789 VND"))
        for (text in listOf("ACB 123456789 Đặng Văn A", "ACB 123456789 Đ.V.A", "ACB 123456789 vndirect", "ACB 123456789\nVND 5000")) {
            assertEquals("text=$text", listOf("123456789"), accounts(text))
        }
    }

    @Test
    fun oldStyleInvoiceSpellingIsNotAnAccount() {
        for (word in listOf("hoá đơn", "hóa đơn", "hoa don")) {
            assertEquals("word=$word", emptyList<String>(), accounts("MoMo: Thanh toán $word 882910456721"))
        }
    }

    @Test
    fun decomposedVietnameseTextIsReadLikeComposedText() {
        fun nfd(text: String) = Normalizer.normalize(text, Normalizer.Form.NFD)
        assertEquals(listOf("19001234567890"), accounts(nfd("Số tài khoản: 19001234567890")))
        assertEquals(listOf("19001234567890"), accounts(nfd("chuyển khoản vào\t19001234567890")))
        assertEquals(emptyList<String>(), accounts(nfd("VCB: mã giao dịch 20241214123456")))
    }

    @Test
    fun nonBreakingSpacesAreReadAsSpaces() {
        for (space in listOf("\u00A0", "\u202F")) {
            assertEquals(listOf("19001234567890"), accounts("STK 1900 1234 567 890".replace(" ", space)))
            assertEquals(listOf("0912345678"), phones("Gọi 0912 345 678".replace(" ", space)))
        }
    }

    @Test
    fun numbersInsideUrlsOrOtherWordsAreNotAccounts() {
        for (text in listOf(
            "Xem https://momo.vn/order/20241214123456", "https://vcb-xacminh.top/login?id=12345678", "Bán MacBook giá 25000000", "Bmomo 25000000", "acbx 25000000", "_acb 25000000", "acb_ 25000000"
        )) {
            assertEquals("text=$text", emptyList<String>(), accounts(text))
        }
        assertEquals(listOf("19001234567890"), accounts("STK https://a.top 19001234567890"))
        assertEquals(listOf("0912345678"), phones("https://zalo.me/0912345678"))
    }

    @Test
    fun everyPhoneSpellingTheLookupBoxAcceptsIsAlsoFoundInMessages() {
        for (text in listOf(
            "+840912345678", "+84 (0) 912 345 678", "+84(0)912345678", "0084912345678", "0084 912 345 678", "00840912345678", "(0912) 345 678", "(0912)345678", "(+84) 912 345 678"
        )) {
            assertEquals("text=$text", listOf("phone_number" to "0912345678"), extract("Gọi $text ngay"))
            assertEquals("momo $text", listOf("phone_number" to "0912345678"), extract("MoMo $text"))
        }
        for (text in listOf("10084912345678", "+84 (1) 912345678", "0912)) 345678")) {
            assertEquals("text=$text", emptyList<String>(), phones(text))
        }
    }

    @Test
    fun groupsOfFourMayEndWithAShortGroup() {
        assertEquals(listOf("19001234567890"), accounts("STK 1900 1234 5678 90"))
        assertEquals(listOf("19001234567890"), accounts("VCB 1900-1234-5678-90 Nguyen Van A"))
        assertEquals(listOf("1234567890123"), accounts("STK 1234 5678 9012 3"))
        assertEquals(emptyList<String>(), accounts("Vietcombank 1900 5454 13"))
        assertEquals(listOf("1234567890"), accounts("STK 1234 5678 90"))
        assertEquals(emptyList<String>(), accounts("STK 1900 1234 5678 90 500k"))
        assertEquals(emptyList<String>(), accounts("Chuyển khoản 192.168.100.12"))
    }
}
