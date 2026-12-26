package vn.edu.hcmus.smartguard.alert

import org.junit.Assert.assertEquals
import org.junit.Test

class SosMessageTest {
    @Test
    fun missingPhoneIsLeftOut() {
        for (id in listOf(null, "", " ", "\t")) {
            assertEquals("id='$id'", "Người thân đang tiếp xúc với số, tài khoản hoặc đường dẫn lừa đảo mức Nguy hiểm!", SosMessage.forGuardian(id))
        }
    }

    @Test
    fun knownPhoneIsShown() {
        assertEquals("Người thân (0900000001) đang tiếp xúc với số, tài khoản hoặc đường dẫn lừa đảo mức Nguy hiểm!", SosMessage.forGuardian("0900000001"))
    }
}
