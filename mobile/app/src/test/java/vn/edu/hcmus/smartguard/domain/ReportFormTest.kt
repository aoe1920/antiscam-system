package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.device.PickedImage

class ReportFormTest {
    private fun png(size: Int = 128): PickedImage = PickedImage("image/png", ByteArray(size) { 1 })

    private fun validDraft(): ReportDraft = ReportDraft(
        targetType = ReportTargetType.BANK_ACCOUNT,
        targetValue = "1029 3847-56",
        incident = IncidentType.DEPOSIT_SCAM,
        description = "Tôi chuyển cọc 2 triệu rồi bị chặn Zalo ngay sau đó",
        evidence = png(),
        agreed = true
    )

    @Test
    fun parsesKnownTargetTypesAndFallsBackToBankAccount() {
        assertEquals(ReportTargetType.BANK_ACCOUNT, ReportTargetType.fromApi("bank_account"))
        assertEquals(ReportTargetType.PHONE_NUMBER, ReportTargetType.fromApi(" PHONE_NUMBER "))
        assertEquals(ReportTargetType.DOMAIN, ReportTargetType.fromApi("domain"))
        assertEquals(ReportTargetType.SOCIAL_PROFILE, ReportTargetType.fromApi("social_profile"))
        assertEquals(ReportTargetType.BANK_ACCOUNT, ReportTargetType.fromApi("url"))
        assertEquals(ReportTargetType.BANK_ACCOUNT, ReportTargetType.fromApi(""))
        assertEquals(ReportTargetType.BANK_ACCOUNT, ReportTargetType.fromApi(null))
    }

    @Test
    fun normalizesBankAccountAndPhoneNumber() {
        assertEquals("1029384756", ReportForm.normalizeTarget(ReportTargetType.BANK_ACCOUNT, " 1029 3847-56 "))
        assertEquals("123456", ReportForm.normalizeTarget(ReportTargetType.BANK_ACCOUNT, "123.456"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.BANK_ACCOUNT, "12345"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.BANK_ACCOUNT, "1".repeat(20)))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.BANK_ACCOUNT, "12ab3456"))

        assertEquals("0987654321", ReportForm.normalizeTarget(ReportTargetType.PHONE_NUMBER, "+84 987 654 321"))
        assertEquals("0987654321", ReportForm.normalizeTarget(ReportTargetType.PHONE_NUMBER, "0084 987 654 321"))
        assertEquals("0987654321", ReportForm.normalizeTarget(ReportTargetType.PHONE_NUMBER, "84987654321"))
        assertEquals("02838123456", ReportForm.normalizeTarget(ReportTargetType.PHONE_NUMBER, "028 3812 3456"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.PHONE_NUMBER, "12345"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.PHONE_NUMBER, "098765432"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.PHONE_NUMBER, "098765432109"))
    }

    @Test
    fun normalizesDomainAndSocialProfile() {
        assertEquals(
            "vcb-xacthuc.com",
            ReportForm.normalizeTarget(ReportTargetType.DOMAIN, "https://VCB-XacThuc.com/login?x=1#top")
        )
        assertEquals("abc.gov.vn", ReportForm.normalizeTarget(ReportTargetType.DOMAIN, "abc.gov.vn"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.DOMAIN, "localhost"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.DOMAIN, "-bad.com"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.DOMAIN, "xn--bad-.com"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.DOMAIN, "bad.c"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.DOMAIN, "example.com:8080"))

        assertEquals("fb.com/ke.gian", ReportForm.normalizeTarget(ReportTargetType.SOCIAL_PROFILE, "  fb.com/ke.gian  "))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.SOCIAL_PROFILE, "ke gian"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.SOCIAL_PROFILE, "ab"))
        assertNull(ReportForm.normalizeTarget(ReportTargetType.SOCIAL_PROFILE, "a".repeat(257)))
    }

    @Test
    fun validatesEvidenceImageFormatSizeAndPresence() {
        assertEquals(
            "Cần ảnh biên lai chuyển khoản để chống tố cáo sai sự thật.",
            ReportForm.checkEvidence(null)
        )
        assertEquals(
            "Ảnh phải là PNG hoặc JPG.",
            ReportForm.checkEvidence(PickedImage("application/pdf", ByteArray(10) { 1 }))
        )
        assertEquals(
            "Tệp ảnh trống.",
            ReportForm.checkEvidence(PickedImage("image/png", ByteArray(0)))
        )
        assertEquals(
            "Ảnh lớn hơn 5 MB. Hãy chụp lại hoặc nén ảnh.",
            ReportForm.checkEvidence(PickedImage("image/jpeg", ByteArray(ReportForm.EVIDENCE_MAX_BYTES + 1)))
        )
        assertNull(ReportForm.checkEvidence(PickedImage("image/jpeg", ByteArray(ReportForm.EVIDENCE_MAX_BYTES))))
        assertNull(ReportForm.checkEvidence(png()))
    }

    @Test
    fun countsDescriptionCharactersAfterTrim() {
        val shortPadded = "   " + "a".repeat(19) + "   "
        assertEquals(19, ReportForm.descriptionLength(shortPadded))
        assertEquals("19/2.000 ký tự", ReportForm.descriptionCounter(shortPadded))
        assertEquals(
            "Mô tả ít nhất 20 ký tự để kiểm duyệt viên hiểu sự việc.",
            ReportForm.validateStep(1, validDraft().copy(description = shortPadded))[ReportField.DESCRIPTION]
        )

        val exactMinPadded = "   " + "a".repeat(20) + "\n\t"
        assertEquals(20, ReportForm.descriptionLength(exactMinPadded))
        assertEquals("20/2.000 ký tự", ReportForm.descriptionCounter(exactMinPadded))
        assertTrue(ReportForm.validateStep(1, validDraft().copy(description = exactMinPadded)).isEmpty())

        val exactMaxPadded = "  " + "a".repeat(2_000) + "  "
        assertEquals(2_000, ReportForm.descriptionLength(exactMaxPadded))
        assertTrue(ReportForm.validateStep(1, validDraft().copy(description = exactMaxPadded)).isEmpty())

        val tooLong = "a".repeat(2_001)
        assertEquals(
            "Mô tả tối đa 2.000 ký tự.",
            ReportForm.validateStep(1, validDraft().copy(description = tooLong))[ReportField.DESCRIPTION]
        )
    }

    @Test
    fun validatesEachStepIndependentlyAndFindsFirstInvalidStep() {
        val full = validDraft()
        for (step in 0..2) {
            assertEquals(emptyMap<ReportField, String>(), ReportForm.validateStep(step, full))
        }
        assertNull(ReportForm.firstInvalidStep(full))

        val empty = ReportForm.empty().copy(description = "ngắn")
        assertEquals(setOf(ReportField.TARGET_VALUE), ReportForm.validateStep(0, empty).keys)
        assertEquals(setOf(ReportField.INCIDENT, ReportField.DESCRIPTION), ReportForm.validateStep(1, empty).keys)
        assertEquals(setOf(ReportField.EVIDENCE, ReportField.AGREED), ReportForm.validateStep(2, empty).keys)
        assertEquals(0, ReportForm.firstInvalidStep(empty)?.first)

        val wrongDomain = full.copy(targetType = ReportTargetType.DOMAIN)
        assertEquals(
            "Tên miền chưa đúng, ví dụ: tenmien.com",
            ReportForm.validateStep(0, wrongDomain)[ReportField.TARGET_VALUE]
        )
    }

    @Test
    fun formatsSummaryTargetForDisplay() {
        assertEquals(
            "SĐT: 0365 862 273",
            ReportForm.formatSummaryTarget(ReportTargetType.PHONE_NUMBER, "+84 365 862 273")
        )
        assertEquals(
            "STK: 1029384756",
            ReportForm.formatSummaryTarget(ReportTargetType.BANK_ACCOUNT, "1029 3847 56")
        )
        assertEquals(
            "Website: vcb-fake.com",
            ReportForm.formatSummaryTarget(ReportTargetType.DOMAIN, "https://VCB-Fake.com/pay")
        )
    }
}
