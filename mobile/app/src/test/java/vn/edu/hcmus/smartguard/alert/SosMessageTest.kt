package vn.edu.hcmus.smartguard.alert

import org.junit.Assert.assertEquals
import org.junit.Test

class SosMessageTest {
    @Test
    fun missingPhoneIsLeftOut() {
        for (id in listOf(null, "", " ", "\t")) {
            assertEquals("id='$id'", "Người thân đang tiếp xúc thực thể lừa đảo mức CRITICAL!", SosMessage.forGuardian(id))
        }
    }

    @Test
    fun knownPhoneIsShown() {
        assertEquals("Người thân (0900000001) đang tiếp xúc thực thể lừa đảo mức CRITICAL!", SosMessage.forGuardian("0900000001"))
    }
}
