package vn.edu.hcmus.smartguard.data.remote

import java.io.IOException
import kotlinx.coroutines.runBlocking
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.domain.LookupRequest
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.domain.RiskTone

class LookupServiceTest {
    private class FakeApi(
        private val entity: () -> VerificationDto? = { null },
        private val url: () -> UrlInspectDto? = { null },
        private val qr: () -> VietQrDataDto? = { null }
    ) : SmartGuardApiService {
        override suspend fun verifyEntity(body: VerifyEntityPayload) = ApiEnvelope(true, entity(), null)
        override suspend fun verifyUrl(body: UrlInspectPayload) = ApiEnvelope(true, url(), null)
        var lastQr: VietQrPayload? = null

        override suspend fun verifyVietQr(body: VietQrPayload): ApiEnvelope<VietQrDataDto> {
            lastQr = body
            return ApiEnvelope(true, qr(), null)
        }
        override suspend fun triggerSos(body: SosTriggerPayload): Map<String, Any> = error("unused")
        override suspend fun registerDevice(body: RegisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun getHistory(userId: String?, limit: Int): ApiEnvelope<List<Map<String, Any>>> = error("unused")
        override suspend fun keepAlive(): Map<String, Any> = error("unused")
    }

    private val generic = listOf("Thẩm định nhanh hoàn tất", "Thẩm định đa kênh bài đăng hoàn tất", "Kiểm tra đường dẫn hoàn tất")

    private fun verdict(
        type: String,
        score: Double,
        level: String,
        message: String = generic[0],
        patterns: List<String>? = null,
        tactics: List<String>? = null,
        whitelisted: Boolean = false
    ) = VerificationDto(type, "0900000001", score, level, level == "CRITICAL", 0, message, patterns, whitelisted, tactics)

    private fun entity(type: String, answer: VerificationDto?): LookupOutcome = runBlocking {
        LookupService(FakeApi(entity = { answer })).lookup(LookupRequest.Entity(type, "0900000001"), null)
    }

    private fun qr(answer: () -> VietQrDataDto?): LookupOutcome = runBlocking {
        LookupService(FakeApi(qr = answer)).lookup(LookupRequest.VietQr("000201"))
    }

    private fun qrData(check: VietQrRiskDto?, account: String? = "123456789", amount: Double? = 1_000_000.0) =
        VietQrDataDto("970436", "Vietcombank", account, amount, "Dat coc", check)

    private fun assertComplete(outcome: LookupOutcome) {
        assertTrue(outcome.subject.isNotBlank())
        assertTrue(outcome.risk.label.isNotBlank())
        assertTrue(outcome.risk.score.isNotBlank())
        assertTrue(outcome.reason.isNotBlank())
        for (text in generic) assertFalse("câu chung: ${outcome.reason}", outcome.reason.contains(text, ignoreCase = true))
    }

    @Test
    fun everyLevelOfEveryTypeHasASpecificReason() {
        val levels = listOf(100.0 to "SAFE", 65.0 to "CAUTION", 40.0 to "HIGH_RISK", 5.0 to "CRITICAL")
        for (type in listOf("phone_number", "bank_account", "content_text")) for ((score, level) in levels) {
            for (message in generic) assertComplete(entity(type, verdict(type, score, level, message)))
        }
    }

    @Test
    fun aDangerousCheckRemembersWhatKindOfThingWasChecked() {
        for (type in listOf("phone_number", "bank_account", "content_text")) {
            assertEquals(type, entity(type, verdict(type, 5.0, "CRITICAL")).alert?.entityType)
        }
        val link = LookupService(FakeApi(url = { UrlInspectDto("https://a.top", "a.top", true, null, null, 95.0, false, null) }))
        val outcome = runBlocking { link.lookup(LookupRequest.Entity("domain", "https://a.top"), null) }
        assertEquals("domain", outcome.alert?.entityType)
    }

    @Test
    fun offlineStillShowsAFullCardWithoutAScore() {
        val outcomes = listOf("phone_number", "bank_account", "content_text", "domain").map { entity(it, null) } +
            qr { throw IOException("offline") }
        for (outcome in outcomes) {
            assertComplete(outcome)
            assertEquals("Chưa xác thực được", outcome.risk.label)
            assertEquals("–", outcome.risk.score)
            assertNull(outcome.alert)
        }
    }

    @Test
    fun aQrCheckIsKeptUnderTheAccount() = runBlocking {
        val api = FakeApi(qr = { qrData(VietQrRiskDto(15.0, "CRITICAL", true)) })
        LookupService(api).lookup(LookupRequest.VietQr("000201"), "0900000001")
        assertEquals(VietQrPayload("000201", "0900000001", "ANDROID"), api.lastQr)
    }

    @Test
    fun aDangerousAccountInsideAVietQrRaisesTheAlert() {
        val outcome = qr { qrData(VietQrRiskDto(15.0, "CRITICAL", true)) }
        assertComplete(outcome)
        assertEquals("Nguy hiểm", outcome.risk.label)
        assertEquals(RedAlert("123456789", 15.0, outcome.reason, "bank_account"), outcome.alert)
        assertEquals(
            listOf("Ngân hàng" to "Vietcombank", "Số tài khoản" to "123456789", "Số tiền" to "1.000.000 đ", "Nội dung" to "Dat coc"),
            outcome.facts
        )
    }

    @Test
    fun sosNamesTheCheckedNumberNotTheRawQrOrTheSpacedText() {
        assertEquals("123456789", qr { qrData(VietQrRiskDto(15.0, "CRITICAL", true)) }.entity)
        val phone = entity("phone_number", verdict("phone_number", 40.0, "HIGH_RISK"))
        assertEquals("0900 000 001", phone.subject)
        assertEquals("0900000001", phone.entity)
        assertEquals("Mã VietQR", qr { throw IOException("offline") }.entity)
    }

    @Test
    fun aVietQrWithoutAUsableCheckIsNeverCalledSafeOrDangerous() {
        val answers = listOf(qrData(null), qrData(VietQrRiskDto(0.0, "SAFE", false)), qrData(null, account = null), qrData(null, account = " "))
        for (answer in answers) {
            val outcome = qr { answer }
            assertComplete(outcome)
            assertEquals(RiskTone.UNKNOWN, outcome.risk.tone)
            assertNull(outcome.alert)
        }
    }

    @Test
    fun aBrokenVietQrIsNotBlamedOnTheNetwork() {
        val outcome = qr { throw HttpException(Response.error<Any>(400, "{}".toResponseBody())) }
        assertTrue(outcome.reason.startsWith("Mã QR bị hỏng"))
        assertFalse(outcome.reason.contains("mạng"))
    }

    @Test
    fun officialEntriesAreGreenOnlyWhenTheServerSaysSo() {
        val link = UrlInspectDto("https://google.com/", "google.com", false, null, null, 0.0, false, "note")
        for ((flag, tone) in listOf(true to RiskTone.SAFE, false to RiskTone.UNKNOWN, null to RiskTone.UNKNOWN)) {
            val outcome = runBlocking {
                LookupService(FakeApi(url = { link.copy(is_whitelisted = flag) }))
                    .lookup(LookupRequest.Entity("domain", "google.com"), null)
            }
            assertComplete(outcome)
            assertEquals("flag=$flag", tone, outcome.risk.tone)
            val account = qr { qrData(VietQrRiskDto(100.0, "SAFE", false, flag)) }
            assertEquals("flag=$flag", tone, account.risk.tone)
        }
        val hotline = entity("phone_number", verdict("phone_number", 100.0, "SAFE", "Đã xác minh thuộc danh mục chính thức (Tổng đài Vietcombank).", whitelisted = true))
        assertEquals("An toàn", hotline.risk.label)
        assertEquals("Đã xác minh thuộc danh mục chính thức (Tổng đài Vietcombank).", hotline.reason)
    }

    @Test
    fun tacticsAreShownWithTheWebLabels() {
        val outcome = entity("content_text", verdict("content_text", 65.0, "CAUTION", tactics = listOf("URGENCY", "DEPOSIT", "URGENCY")))
        assertEquals(listOf("Hối thúc, tạo khan hiếm giả", "Đòi chuyển cọc hoặc phí trước"), outcome.tactics)
        assertEquals("Có các dấu hiệu thường gặp ở tin lừa đảo:", outcome.reason)
    }

    @Test
    fun theRedAlertNamesTheTacticsBecauseItHasNoLabels() {
        val outcome = entity("content_text", verdict("content_text", 5.0, "CRITICAL", tactics = listOf("DEPOSIT")))
        assertEquals("Đòi chuyển cọc hoặc phí trước", outcome.alert?.reason)
        assertEquals(listOf("Đòi chuyển cọc hoặc phí trước"), outcome.tactics)
    }

    @Test
    fun moneyUsesDotsAndTheDongSign() {
        val cases = mapOf(1_000_000.0 to "1.000.000 đ", 500.0 to "500 đ", 12_345_678.0 to "12.345.678 đ")
        for ((amount, text) in cases) assertEquals(text, LookupService.formatMoney(amount))
    }
}
