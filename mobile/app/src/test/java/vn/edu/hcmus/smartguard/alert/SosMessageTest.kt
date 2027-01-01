package vn.edu.hcmus.smartguard.alert

import org.junit.Assert.assertEquals
import org.junit.Test

class SosMessageTest {
    private fun of(phone: String?, name: String?) = SosMessage.forGuardian(phone, name)

    @Test
    fun theRelativeIsNamedWithTheirPhoneNumber() {
        assertEquals("Nguyễn Văn An (0900 000 001) vừa gặp đối tượng nguy hiểm.", of("0900000001", "Nguyễn Văn An"))
        assertEquals("Nguyễn Văn An (0900 000 001) vừa gặp đối tượng nguy hiểm.", of(" +84900000001 ", " Nguyễn  Văn\nAn "))
    }

    @Test
    fun withoutANameThePhoneNumberStillTellsWhoItIs() {
        for (name in listOf(null, "", " ", "\u200B")) {
            assertEquals("tên='$name'", "Người thân (0900 000 001) vừa gặp đối tượng nguy hiểm.", of("0900000001", name))
        }
    }

    @Test
    fun anythingThatIsNotAPhoneNumberIsLeftOut() {
        for (id in listOf(null, "", " ", "5f1c0a52-0c6e-4b7e-9d62-1f0c2f1d3a11", "123")) {
            assertEquals("id='$id'", "Nguyễn Văn An vừa gặp đối tượng nguy hiểm.", of(id, "Nguyễn Văn An"))
            assertEquals("id='$id'", "Người thân vừa gặp đối tượng nguy hiểm.", of(id, null))
        }
    }

    @Test
    fun aVeryLongNameDoesNotPushThePhoneNumberOut() {
        assertEquals("a".repeat(60) + " (0900 000 001) vừa gặp đối tượng nguy hiểm.", of("0900000001", "a".repeat(300)))
    }

    @Test
    fun anSosPressedByHandAsksForACallInsteadOfNamingAScam() {
        assertEquals("Người thân (0900 000 001) vừa bấm SOS. Hãy gọi lại ngay.", SosMessage.pressedByHand("0900000001", null))
        assertEquals("Mẹ (0900 000 001) vừa bấm SOS. Hãy gọi lại ngay.", SosMessage.pressedByHand("0900000001", "Mẹ"))
        for (blank in listOf(null, "", " ")) {
            assertEquals("Người thân vừa bấm SOS. Hãy gọi lại ngay.", SosMessage.pressedByHand(blank, blank))
        }
    }
}
