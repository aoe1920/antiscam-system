package vn.edu.hcmus.smartguard.alert

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.domain.RedAlert

class AlertSourceTest {
    @Test
    fun everySourceHasItsOwnTitleAndIcon() {
        val all = AlertSource.values().toList()
        assertEquals(all.size, all.map { it.title }.toSet().size)
        assertEquals(all.size, all.map { it.icon }.toSet().size)
    }

    @Test
    fun theTitleStartsWithWhereTheAlertCameFrom() {
        assertTrue(AlertSource.CALL.title.startsWith("Cuộc gọi"))
        assertTrue(AlertSource.MESSAGE.title.startsWith("Tin nhắn"))
        assertTrue(AlertSource.EMAIL.title.startsWith("Email"))
        assertTrue(AlertSource.FAMILY.title.endsWith("người thân"))
    }

    @Test
    fun callsAndMessagesHaveDifferentColours() {
        assertEquals(AlertTone.RED, AlertSource.CALL.tone)
        assertEquals(AlertTone.ORANGE, AlertSource.MESSAGE.tone)
        assertEquals(AlertTone.ORANGE, AlertSource.EMAIL.tone)
    }

    @Test
    fun theAdviceFitsWhatTheMessageContains() {
        val expected = mapOf(
            "domain" to "Đừng mở liên kết",
            "phone_number" to "Đừng gọi lại số này",
            "bank_account" to "Đừng chuyển tiền",
            "content_text" to "Đừng làm theo yêu cầu"
        )
        for (source in listOf(AlertSource.MESSAGE, AlertSource.EMAIL)) {
            for ((type, advice) in expected) assertEquals("$source $type", advice, source.advice(type))
        }
        for (type in expected.keys) {
            assertEquals("Hãy từ chối cuộc gọi", AlertSource.CALL.advice(type))
            assertEquals("Hãy gọi hỏi thăm ngay", AlertSource.FAMILY.advice(type))
        }
    }

    @Test
    fun aFamilyNoticeStartsWithWhoNeedsHelp() {
        val reason = SosMessage.forGuardian("0900000001", "Nguyễn Văn An")
        assertEquals(
            "Nguyễn Văn An (0900 000 001) vừa gặp đối tượng nguy hiểm. 0977 000 111, 15 trên 100 điểm.",
            AlertSource.FAMILY.notice(RedAlert("0977000111", 15.0, reason))
        )
    }

    @Test
    fun otherNoticesStartWithTheNumberOrLink() {
        for (source in AlertSource.values().filter { it != AlertSource.FAMILY }) {
            assertEquals("$source", "0977 000 111, 15 trên 100 điểm. Đã bị tố cáo", source.notice(RedAlert("0977000111", 15.0, "Đã bị tố cáo")))
        }
    }
}
