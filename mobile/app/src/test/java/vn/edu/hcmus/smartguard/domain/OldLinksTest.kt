package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.OldLinkDto
import vn.edu.hcmus.smartguard.data.remote.OldLinksDto

class OldLinksTest {
    private val binh = "0900000002"
    private val chi = "0900000003"

    private fun link(phone: String?, name: String?, confirmed: Boolean?) = OldLinkDto(phone, name, confirmed)

    private fun home(vararg phones: String, owner: Boolean = true) =
        Family("f-1", owner, phones.map { FamilyMember(it, null, active = true, isOwner = false, isMe = false, muted = false) })

    @Test
    fun nobodySeesANoteWithoutOldLinks() {
        for (dto in listOf(null, OldLinksDto(), OldLinksDto(emptyList(), emptyList()), OldLinksDto(listOf(null, link(null, "Bình", true), link(" ", null, null))))) {
            assertEquals(emptyList<String>(), OldLinks.notes(dto, null))
        }
    }

    @Test
    fun aConfirmedLinkStillSendsSosAndPointsToTheFamily() {
        val note = OldLinks.notes(OldLinksDto(guardians = listOf(link(binh, "Bình", true))), null).single()
        assertTrue(note, "liên kết bảo hộ kiểu cũ với Bình" in note)
        assertTrue(note, "vẫn gửi như trước, kể cả khi đã tắt thông báo trong gia đình" in note)
        assertTrue(note, "Hãy mời Bình vào gia đình" in note)
    }

    @Test
    fun aConfirmedLinkInsideTheFamilyIsStillMentionedButNotInvitedAgain() {
        val note = OldLinks.notes(OldLinksDto(wards = listOf(link(binh, "Bình", true))), home(binh)).single()
        assertTrue(note, "kể cả khi đã tắt thông báo" in note)
        assertFalse(note, "mời" in note.lowercase())
    }

    @Test
    fun anUnconfirmedInviteSaysItSendsNothing() {
        val dto = OldLinksDto(wards = listOf(link(binh, null, false), link(chi, "SmartGuard 0003", null)))
        val note = OldLinks.notes(dto, null).single()
        assertTrue(note, "với 0900 000 002 và 0900 000 003 chưa được xác nhận nên không gửi SOS" in note)
        assertEquals(emptyList<String>(), OldLinks.notes(dto, home(binh, chi)))
    }

    @Test
    fun onlyTheOwnerIsToldToInvite() {
        val dto = OldLinksDto(guardians = listOf(link(binh, "Bình", false)))
        assertTrue("Nhờ chủ gia đình mời Bình vào gia đình" in OldLinks.notes(dto, home(chi, owner = false)).single())
        assertTrue("Hãy mời Bình vào gia đình" in OldLinks.notes(dto, home(chi, owner = true)).single())
    }

    @Test
    fun aPersonLinkedBothWaysIsNamedOnceAndConfirmedWins() {
        val dto = OldLinksDto(guardians = listOf(link(binh, "Bình", false)), wards = listOf(link(binh, "Bình", true)))
        val note = OldLinks.notes(dto, home(binh)).single()
        assertEquals(1, Regex("Bình").findAll(note).count())
        assertFalse("chưa được xác nhận" in note)
    }
}
