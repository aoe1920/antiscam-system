package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AccountPhoneTest {
    private val now = 1_800_000_000_000L

    private fun session(phone: String, expiresAt: Long = now + 60_000L) =
        Session("tok", SessionUser("u-1", "An", phone, null, UserRole.USER), expiresAt)

    @Test
    fun onlyALiveSessionWithAPersonalNumberHasAPhone() {
        assertEquals("0900000001", AccountPhone.of(session("0900000001"), now))
        assertEquals("0900000001", AccountPhone.of(session("+84 900 000 001"), now))
        assertNull(AccountPhone.of(null, now))
        assertNull(AccountPhone.of(session("0900000001", now - 1), now))
        assertNull(AccountPhone.of(session("admin"), now))
    }

    @Test
    fun switchingAccountReplacesTheNumberKeptOnThePhone() {
        assertEquals("0900000002", AccountPhone.toSave("0900000001", "0900000002"))
        assertEquals("0900000002", AccountPhone.toSave(null, "+84900000002"))
    }

    @Test
    fun signingOutOrTheSameNumberChangesNothing() {
        assertNull(AccountPhone.toSave("0900000001", null))
        assertNull(AccountPhone.toSave("0900000001", "0900000001"))
        assertNull(AccountPhone.toSave("0900000001", "+84900000001"))
        assertNull(AccountPhone.toSave("0900000001", "admin"))
    }
}
