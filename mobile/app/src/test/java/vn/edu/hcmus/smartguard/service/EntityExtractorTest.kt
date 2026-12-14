package vn.edu.hcmus.smartguard.service

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EntityExtractorTest {
    private fun extract(text: String) = EntityExtractor.extractIdentifiersOnly(text)

    @Test
    fun extractsPhoneAndNormalizesCountryCode() {
        val result = extract("Gọi ngay +84912345678 hoặc 0987654321 để nhận thưởng")
        assertEquals(
            setOf("phone_number" to "0912345678", "phone_number" to "0987654321"),
            result.toSet()
        )
    }

    @Test
    fun extractsAccountOnlyWhenKeywordPresent() {
        val result = extract("Chuyển khoản STK 1234567890123 Vietcombank gấp")
        assertTrue(("bank_account" to "1234567890123") in result)
    }

    @Test
    fun ignoresPlainLongNumbers() {
        assertTrue(extract("Mã đơn hàng 20241214123456 đã giao").isEmpty())
        assertTrue(extract("Mã OTP của bạn là 123456789012").isEmpty())
    }

    @Test
    fun phoneIsNotReportedAsBankAccount() {
        val result = extract("Số tài khoản: 0912345678")
        assertTrue(result.none { it.first == "bank_account" })
        assertTrue(("phone_number" to "0912345678") in result)
    }

    @Test
    fun extractsUrl() {
        val result = extract("Xem tại https://vcb-xacminh.top/login ngay")
        assertTrue(("domain" to "https://vcb-xacminh.top/login") in result)
    }

    @Test
    fun emptyForNormalChat() {
        assertTrue(extract("Chiều nay đi cà phê nhé").isEmpty())
    }
}
