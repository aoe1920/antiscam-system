package vn.edu.hcmus.smartguard.domain

import com.google.gson.Gson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

class AlertReasonTest {
    private val linked = "Có liên kết với báo cáo lừa đảo đã xác minh."
    private val content = "Nội dung có nhiều dấu hiệu lừa đảo."

    private fun verdict(
        patterns: List<String?>? = null,
        message: String = "Thẩm định nhanh hoàn tất",
        type: String = "phone_number"
    ) = VerificationDto(type, "0900000001", 15.0, "CRITICAL", true, 1, message, patterns)

    private fun parsed(json: String): VerificationDto = Gson().fromJson(json, VerificationDto::class.java)

    @Test
    fun usesTheServerPatternInsteadOfTheStatusMessage() {
        assertEquals("Giả danh công an", AlertReason.of(verdict(listOf("Giả danh công an"))))
    }

    @Test
    fun joinsDistinctPatternsInOrder() {
        assertEquals("A; B", AlertReason.of(verdict(listOf("A", "B", "A"))))
    }

    @Test
    fun skipsNullAndBlankPatterns() {
        assertEquals("A", AlertReason.of(verdict(listOf(null, "", "  ", "\n", " A "))))
        for (empty in listOf(null, emptyList(), listOf(null), listOf(""), listOf(" ", null))) {
            assertEquals("patterns=$empty", linked, AlertReason.of(verdict(empty)))
        }
    }

    @Test
    fun genericCompletionMessagesAreNeverShown() {
        val generic = listOf(
            "Thẩm định nhanh hoàn tất", "Thẩm định hoàn tất", "Thẩm định đa kênh bài đăng hoàn tất", "Kiểm tra đường dẫn hoàn tất",
            " Thẩm định nhanh hoàn tất ", "Thẩm định nhanh hoàn tất.", "THẨM ĐỊNH NHANH HOÀN TẤT", "", "   "
        )
        for (message in generic) {
            assertEquals("message='$message'", linked, AlertReason.of(verdict(message = message)))
        }
    }

    @Test
    fun meaningfulMessagesAreKeptWhenThereIsNoPattern() {
        for (message in listOf("Cảnh báo từ danh sách đen cục bộ", "FAKE_BANK — giả mạo VIETCOMBANK — Đã kiểm tra đầy đủ")) {
            assertEquals(message, AlertReason.of(verdict(message = message)))
        }
    }

    @Test
    fun freeTextWithoutPatternDoesNotClaimALinkedReport() {
        assertEquals(content, AlertReason.of(verdict(type = "content_text")))
        assertEquals(content, AlertReason.of(verdict(message = "Kiểm tra đường dẫn hoàn tất", type = "domain")))
        assertEquals("A", AlertReason.of(verdict(listOf("A"), type = "content_text")))
        assertEquals(linked, AlertReason.of(verdict(type = "bank_account")))
    }

    @Test
    fun lineBreaksAndRepeatedSpacesCollapse() {
        assertEquals("A B C", AlertReason.of(verdict(listOf("A\r\n\tB   C"))))
    }

    @Test
    fun lengthBoundaryIsTwoHundredCharacters() {
        for (length in listOf(1, 199, 200)) {
            val text = "x".repeat(length)
            assertEquals("length=$length", text, AlertReason.of(verdict(listOf(text))))
        }
        for (length in listOf(201, 202, 5000)) {
            val shown = AlertReason.of(verdict(listOf("x".repeat(length))))
            assertEquals("length=$length", "x".repeat(199) + "…", shown)
        }
    }

    @Test
    fun joinedPatternsRespectTheSameLimit() {
        val shown = AlertReason.of(verdict(listOf("a".repeat(150), "b".repeat(150))))
        assertEquals(200, shown.length)
        assertTrue(shown.endsWith("…"))
    }

    @Test
    fun readsPatternsFromBackendJson() {
        val base = """"entity_type":"phone_number","entity_value":"0900000001","credit_score":15.0,"risk_level":"CRITICAL","trigger_sos":true,"graph_depth":1"""
        assertEquals("P", AlertReason.of(parsed("""{$base,"detected_patterns":["P"],"message":"Thẩm định nhanh hoàn tất"}""")))
        assertEquals(linked, AlertReason.of(parsed("""{$base,"detected_patterns":[],"message":"Thẩm định nhanh hoàn tất"}""")))
        assertEquals(linked, AlertReason.of(parsed("""{$base,"detected_patterns":null,"message":null}""")))
        assertEquals(linked, AlertReason.of(parsed("""{$base}""")))
        assertEquals("P", AlertReason.of(parsed("""{$base,"detected_patterns":[null,"P"]}""")))
    }

    @Test
    fun messageCollapsesWhitespaceAndFiltersMultiDotGenericText() {
        for (generic in listOf("Thẩm định\nnhanh  hoàn tất", "Thẩm định\tnhanh hoàn tất...", "Kiểm tra   đường dẫn hoàn tất..")) {
            assertEquals("generic='$generic'", linked, AlertReason.of(verdict(message = generic)))
        }
        assertEquals("Cảnh báo lừa đảo ngân hàng", AlertReason.of(verdict(message = "Cảnh báo\r\n  lừa đảo\tngân hàng")))
    }

    @Test
    fun longMeaningfulMessageIsAlsoShortenedToTwoHundredCharacters() {
        val exact = "m".repeat(200)
        assertEquals(exact, AlertReason.of(verdict(message = exact)))
        val over = AlertReason.of(verdict(message = "m".repeat(250)))
        assertEquals("m".repeat(199) + "…", over)
        assertEquals(200, over.length)
    }

    @Test
    fun patternsDeduplicateAfterNormalizingWhitespace() {
        val shown = AlertReason.of(verdict(listOf("Giả danh công an", "  Giả danh   công an\n", "Giả danh\tcông an")))
        assertEquals("Giả danh công an", shown)
    }

    @Test
    fun surrogateBoundaryPreservesCompleteEmojiAndDropsOnlyHalfPair() {
        val split = AlertReason.of(verdict(listOf("x".repeat(198) + "🚨🚨")))
        assertEquals("x".repeat(198) + "…", split)
        assertEquals(199, split.length)

        val complete = AlertReason.of(verdict(listOf("x".repeat(197) + "🚨🚨")))
        assertEquals("x".repeat(197) + "🚨…", complete)
        assertEquals(200, complete.length)
        assertFalse(Character.isHighSurrogate(complete[complete.length - 2]))

        val vietnameseExact = "á".repeat(200)
        assertEquals(vietnameseExact, AlertReason.of(verdict(listOf(vietnameseExact))))
        assertEquals("á".repeat(199) + "…", AlertReason.of(verdict(listOf("á".repeat(201)))))
    }
}
