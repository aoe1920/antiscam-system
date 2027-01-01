package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import vn.edu.hcmus.smartguard.alert.SosMessage
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.UrlInspectDto
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

class PlainLanguageTest {
    private val code = Regex("[A-Z]{2,}_[A-Z_]+|\\bML:|\\b(SAFE|CAUTION|CRITICAL|PHISHING|MALWARE|MANIPULATION)\\b|Hamming|chưa cấu hình", RegexOption.IGNORE_CASE)

    private fun assertPlain(text: String) = assertFalse("còn mã kỹ thuật: '$text'", code.containsMatchIn(text))

    private fun reason(vararg patterns: String, type: String = "content_text") = AlertReason.of(
        VerificationDto(type, "x", 15.0, "CRITICAL", true, 1, "Thẩm định đa kênh bài đăng hoàn tất", patterns.toList())
    )

    private fun url(threat: String?, brand: String? = null, malicious: Boolean = true, penalty: Double = 95.0) =
        EntityVerifier.fromUrlResult(
            "https://a.top",
            UrlInspectDto("https://a.top", "a.top", malicious, threat, brand, penalty, true,
                "Chỉ đối chiếu danh sách cục bộ (chưa cấu hình khóa Google Safe Browsing)")
        )

    @Test
    fun serverPatternsLoseTheirTechnicalParts() {
        val cases = mapOf(
            "ML: Giả danh cơ quan công an (87%)" to "Giả danh cơ quan công an",
            "Tên miền nguy hiểm: vcb-xacminh.top (FAKE_BANK)" to "Tên miền nguy hiểm: vcb-xacminh.top (giả mạo ngân hàng hoặc ví điện tử)",
            "Tên miền nguy hiểm: a.top (NEW_THREAT_CODE)" to "Tên miền nguy hiểm: a.top",
            "Phát hiện ảnh căn hộ trùng lặp với kho lừa đảo (Hamming distance: 4)" to "Phát hiện ảnh căn hộ trùng lặp với kho lừa đảo",
            "Thực thể 0900000001: Giả danh công an" to "0900000001: Giả danh công an",
            "Mạo danh công an / Viện kiểm sát / Tòa án (3 dấu hiệu)" to "Mạo danh công an / Viện kiểm sát / Tòa án (3 dấu hiệu)"
        )
        for ((raw, expected) in cases) assertEquals(expected, reason(raw))
    }

    @Test
    fun aBareUnknownCodeBecomesAPlainSentence() {
        for (raw in listOf("SOME_NEW_CODE", "DEPOSIT_SCAM", "PHISHING")) assertPlain(reason(raw))
        assertEquals("Có dấu hiệu lừa đảo", reason("SOME_NEW_CODE"))
    }

    @Test
    fun everyLinkThreatIsExplainedInVietnamese() {
        val threats = listOf(
            "FAKE_BANK", "PHISHING", "SOCIAL_ENGINEERING", "MALWARE", "UNWANTED_SOFTWARE", "MALWARE_APK_DROP", "SUSPICIOUS_TLD", "MADE_UP_CODE"
        )
        for (threat in threats) for (brand in listOf(null, "VIETCOMBANK")) {
            val message = url(threat, brand).message
            assertPlain(message)
            assertFalse("threat=$threat", message.isBlank())
        }
        assertEquals("Có dấu hiệu lừa đảo.", url("MADE_UP_CODE").message)
        assertEquals("Giả mạo trang chính thức của VIETCOMBANK.", url("FAKE_BANK", "VIETCOMBANK").message)
    }

    @Test
    fun aCleanLinkNeverShowsTheServerNote() {
        assertPlain(url(null, malicious = false, penalty = 0.0).message)
    }

    @Test
    fun theGuardianAlertHasNoCodes() {
        for (user in listOf(null, "", "0911111111")) {
            assertPlain(SosMessage.forGuardian(user))
            assertPlain(SosMessage.pressedByHand(user, null))
        }
    }
}
