package vn.edu.hcmus.smartguard.data.remote

import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Test
import vn.edu.hcmus.smartguard.domain.AlertReason
import vn.edu.hcmus.smartguard.domain.RiskPolicy

class ServerResponseTest {
    private class JsonApi(private val json: String) : SmartGuardApiService {
        private inline fun <reified T> read(): ApiEnvelope<T> =
            Gson().fromJson(json, object : TypeToken<ApiEnvelope<T>>() {}.type)

        override suspend fun verifyEntity(body: VerifyEntityPayload): ApiEnvelope<VerificationDto> = read()
        override suspend fun verifyUrl(body: UrlInspectPayload): ApiEnvelope<UrlInspectDto> = read()
        override suspend fun verifyVietQr(body: VietQrPayload): ApiEnvelope<VietQrDataDto> = read()
        override suspend fun triggerSos(body: SosTriggerPayload): Map<String, Any> = error("unused")
        override suspend fun registerDevice(body: RegisterDevicePayload): Map<String, Any> = error("unused")
        override suspend fun linkGuardian(body: LinkGuardianPayload): Map<String, Any> = error("unused")
        override suspend fun confirmGuardian(body: ConfirmGuardianPayload): Map<String, Any> = error("unused")
        override suspend fun getHistory(userId: String?, limit: Int): ApiEnvelope<List<Map<String, Any>>> = error("unused")
        override suspend fun keepAlive(): Map<String, Any> = error("unused")
    }

    private fun verify(type: String, value: String, json: String) =
        runBlocking { EntityVerifier.verify(type, value, api = JsonApi(json)) }

    @Test
    fun incompleteAnswersNeverRaiseAnAlarmOrCrash() {
        val broken = listOf(
            "{}",
            """{"success":true}""",
            """{"success":true,"data":null}""",
            """{"success":true,"data":{}}""",
            """{"success":true,"data":{"entity_type":"phone_number"}}""",
            """{"success":true,"data":{"risk_level":"SAFE"}}""",
            """{"success":true,"data":{"entity_value":"0900000001","risk_level":"CAUTION","message":"m"}}"""
        )
        for (type in listOf("phone_number", "bank_account", "content_text")) for (json in broken) {
            val verdict = verify(type, "0900000001", json)
            assertEquals("type=$type json=$json", "UNVERIFIED_OFFLINE", verdict.risk_level)
            assertEquals("0900000001", verdict.entity_value)
            assertFalse(
                "type=$type json=$json",
                RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)
            )
            assertNotNull(AlertReason.of(verdict))
        }
    }

    @Test
    fun missingTextFieldsAreFilledFromTheRequest() {
        val verdict = verify("bank_account", "0900000001", """{"data":{"credit_score":15.0,"risk_level":"CRITICAL","trigger_sos":true}}""")
        assertEquals("CRITICAL", verdict.risk_level)
        assertEquals("bank_account", verdict.entity_type)
        assertEquals("0900000001", verdict.entity_value)
        assertEquals("", verdict.message)
    }

    @Test
    fun aMissingLevelIsReadFromTheScore() {
        assertEquals("CAUTION", verify("phone_number", "0900000001", """{"data":{"credit_score":56.0}}""").risk_level)
    }

    @Test
    fun anEmptyLinkAnswerIsNotReportedAsSafe() {
        assertEquals("UNVERIFIED_OFFLINE", verify("domain", "https://a.top", """{"data":{}}""").risk_level)
    }

    @Test
    fun officialLinksAreOnlyThoseTheServerConfirms() {
        val clean = """"normalized_url":"https://google.com/","domain":"google.com","is_malicious":false,"url_penalty":0.0"""
        assertEquals(true, verify("domain", "google.com", """{"data":{$clean,"is_whitelisted":true}}""").is_whitelisted)
        assertEquals(false, verify("domain", "google.com", """{"data":{$clean,"is_whitelisted":false}}""").is_whitelisted ?: false)
        val note = """"note":"Tên miền chính thống nằm trong danh sách an toàn đã xác thực""""
        assertEquals(false, verify("domain", "google.com", """{"data":{$clean,$note}}""").is_whitelisted ?: false)
    }
}
