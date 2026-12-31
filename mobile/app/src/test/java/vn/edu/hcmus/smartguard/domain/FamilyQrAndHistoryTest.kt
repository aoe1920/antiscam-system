package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.service.fcm.FcmMessageRouter

class FamilyQrAndHistoryTest {
    private class MemoryQueueStorage : UnregisterStorage {
        var data: String? = null
        override fun read(): String? = data
        override fun write(raw: String) { data = raw }
    }

    @Test
    fun inviteErrorsMapEveryServerCodeDistinctly() {
        val codes = listOf(
            "INVITE_CODE_INVALID", "INVITE_CODE_EXPIRED", "INVITE_CODE_USED",
            "CANNOT_INVITE_SELF", "ALREADY_MEMBER", "ALREADY_INVITED",
            "IN_OTHER_FAMILY", "FAMILY_FULL", "FAMILY_OWNER_ONLY", "TOO_MANY_INVITES",
            "HISTORY_NOT_SHARED"
        )
        val messages = codes.map { FamilyInviteErrors.messageForCode(it)!! }
        assertEquals(codes.size, messages.toSet().size)
    }

    @Test
    fun fcmRouterDispatchesAreaAlertInviteSosAndIgnoresUnknown() {
        assertEquals(FcmMessageRouter.Kind.SOS, FcmMessageRouter.classify(emptyMap()))
        assertEquals(FcmMessageRouter.Kind.SOS, FcmMessageRouter.classify(mapOf("type" to "SOS")))
        assertEquals(FcmMessageRouter.Kind.AREA_ALERT, FcmMessageRouter.classify(mapOf("type" to "AREA_ALERT")))
        assertEquals(FcmMessageRouter.Kind.FAMILY_INVITE, FcmMessageRouter.classify(mapOf("type" to "FAMILY_INVITE")))
        assertEquals(FcmMessageRouter.Kind.IGNORE, FcmMessageRouter.classify(mapOf("type" to "SOMETHING_NEW")))
    }

    @Test
    fun unregisterQueuePersistsAndDeduplicatesEntries() {
        val storage = MemoryQueueStorage()
        val q1 = UnregisterQueue(storage)
        val e1 = PendingUnregister("0900000111", "fcm-1", "tok-1")
        q1.enqueue(e1)
        q1.enqueue(e1.copy(authToken = "tok-2"))

        val q2 = UnregisterQueue(storage)
        assertEquals(1, q2.list().size)
        assertEquals("tok-2", q2.list().single().authToken)

        q2.remove(e1)
        assertTrue(q2.list().isEmpty())
        assertFalse(storage.data.isNullOrBlank())
    }
}
