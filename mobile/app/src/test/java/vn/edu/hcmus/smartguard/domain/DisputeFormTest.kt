package vn.edu.hcmus.smartguard.domain

import com.google.gson.Gson
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

import vn.edu.hcmus.smartguard.data.device.PickedImage

class DisputeFormTest {
    private val sampleDoc = PickedImage("image/jpeg", byteArrayOf(1, 2, 3))
    private val validShort = DisputeDraft(
        reportId = "rep_demo_001",
        name = "Nguyễn Văn A",
        phone = "0987 654 321",
        citizenId = "0790 9900 1234",
        reason = "Đây là tiền cọc hợp pháp đã hoàn lại",
        frontImage = sampleDoc,
        backImage = sampleDoc
    )

    @Test
    fun acceptsShortReportIdAndUuid() {
        assertTrue(DisputeForm.isValidReportId("rep_demo_001"))
        assertTrue(DisputeForm.isValidReportId("  REP_abc123  "))
        assertTrue(DisputeForm.isValidReportId("550e8400-e29b-41d4-a716-446655440000"))
        assertTrue(DisputeForm.isValidReportId("  550E8400-E29B-41D4-A716-446655440000 "))

        assertFalse(DisputeForm.isValidReportId("rep_ab"))
        assertFalse(DisputeForm.isValidReportId("demo_001"))
        assertFalse(DisputeForm.isValidReportId("550e8400-e29b-41d4-a716-44665544000g"))
        assertFalse(DisputeForm.isValidReportId(""))
    }

    @Test
    fun validatesAllDisputeFieldsAndUsesExpectedMessages() {
        assertEquals(emptyMap<DisputeField, String>(), DisputeForm.validate(validShort))
        assertEquals(
            emptyMap<DisputeField, String>(),
            DisputeForm.validate(validShort.copy(reportId = "550e8400-e29b-41d4-a716-446655440000"))
        )

        assertEquals(
            "Mã báo cáo chưa đúng. Chép lại mã hồ sơ nhận được khi tố cáo.",
            DisputeForm.validate(validShort.copy(reportId = "demo_001"))[DisputeField.REPORT_ID]
        )
        assertEquals(
            "Họ tên từ 2 đến 100 ký tự.",
            DisputeForm.validate(validShort.copy(name = " A "))[DisputeField.NAME]
        )
        assertEquals(
            "Họ tên từ 2 đến 100 ký tự.",
            DisputeForm.validate(validShort.copy(name = "A".repeat(101)))[DisputeField.NAME]
        )
        assertEquals(
            "Họ tên không chứa chữ số.",
            DisputeForm.validate(validShort.copy(name = "Nguyễn Văn 1"))[DisputeField.NAME]
        )
        assertEquals(
            "Số điện thoại phải có 10 hoặc 11 chữ số.",
            DisputeForm.validate(validShort.copy(phone = "123"))[DisputeField.PHONE]
        )
        assertEquals(
            emptyMap<DisputeField, String>(),
            DisputeForm.validate(validShort.copy(phone = "+84 987 654 321"))
        )
        assertEquals(
            "Số CCCD gồm đúng 12 chữ số.",
            DisputeForm.validate(validShort.copy(citizenId = "12345678901"))[DisputeField.CITIZEN_ID]
        )
        assertEquals(
            "Số CCCD gồm đúng 12 chữ số.",
            DisputeForm.validate(validShort.copy(citizenId = "1234567890123"))[DisputeField.CITIZEN_ID]
        )
        assertEquals(
            "Giải trình ít nhất 10 ký tự.",
            DisputeForm.validate(validShort.copy(reason = "   123456789   "))[DisputeField.REASON]
        )
    }

    @Test
    fun keepsCitizenIdOutOfToStringAndOmitsUnusedDocumentUrlFields() {
        val draft = validShort.copy(citizenId = "079099001234", phone = "+84 987 654 321")
        val payload = DisputeForm.toPayload(draft)

        assertFalse(draft.toString().contains("079099001234"))
        assertFalse(draft.toString().contains("987"))
        assertFalse(payload.toString().contains("079099001234"))
        assertFalse(payload.toString().contains("0987654321"))

        assertEquals("rep_demo_001", payload.report_id)
        assertEquals("Nguyễn Văn A", payload.applicant_name)
        assertEquals("0987654321", payload.applicant_phone)
        assertEquals("079099001234", payload.citizen_id)
        assertEquals("Đây là tiền cọc hợp pháp đã hoàn lại", payload.reason)

        val json = Gson().toJson(payload)
        assertFalse(json.contains("citizen_id_front_url"))
        assertFalse(json.contains("citizen_id_back_url"))
        assertFalse(json.contains("bank_confirmation_url"))
    }

    @Test
    fun formatsValidDeadlinesInUserTimeZoneAndReturnsEmptyForInvalidDates() {
        val vn = ZoneId.of("Asia/Ho_Chi_Minh")
        val utc = ZoneId.of("UTC")

        assertEquals("17:05 Thứ Ba, 15/12", DisputeForm.formatDeadline("2026-12-15T10:05:00Z", vn))
        assertEquals("10:05 Thứ Ba, 15/12", DisputeForm.formatDeadline("2026-12-15T10:05:00.123456+00:00", utc))
        assertEquals("17:05 Thứ Ba, 15/12", DisputeForm.formatDeadline("2026-12-15 10:05:00+00", vn))
        assertEquals("09:05 Chủ Nhật, 20/12", DisputeForm.formatDeadline("2026-12-20T09:05:00+0700", vn))

        assertEquals("", DisputeForm.formatDeadline(null, vn))
        assertEquals("", DisputeForm.formatDeadline("", vn))
        assertEquals("", DisputeForm.formatDeadline("   ", vn))
        assertEquals("", DisputeForm.formatDeadline("không phải ngày", vn))
        assertEquals("", DisputeForm.formatDeadline("2026-13-01T10:00:00Z", vn))
        assertEquals("", DisputeForm.formatDeadline("2026-02-30T10:00:00Z", vn))
        assertEquals("", DisputeForm.formatDeadline("2026-02-29T10:00:00Z", vn))
        assertEquals("", DisputeForm.formatDeadline("2026-12-15T25:00:00Z", vn))
        assertEquals("", DisputeForm.formatDeadline("2026-12-15", vn))
    }
}
