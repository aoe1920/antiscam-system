package vn.edu.hcmus.smartguard.domain

import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.FamilyAlertDto
import vn.edu.hcmus.smartguard.data.remote.FamilyAlertsDto
import vn.edu.hcmus.smartguard.data.remote.FamilyDto
import vn.edu.hcmus.smartguard.data.remote.FamilyInviteDto
import vn.edu.hcmus.smartguard.data.remote.FamilyMemberDto
import vn.edu.hcmus.smartguard.data.remote.FamilyViewDto

class FamilyTest {
    private val me = "0900000001"

    private fun member(
        phone: String,
        name: String? = null,
        active: Boolean = true,
        isMe: Boolean = false,
        muted: Boolean = false
    ) = FamilyMember(phone, name, active, isOwner = false, isMe = isMe, muted = muted)

    private fun family(vararg members: FamilyMember, isOwner: Boolean = true) = Family("f-1", isOwner, members.toList())

    private fun alert(id: String, at: String?) = FamilyAlert(id, "0900000002", null, "0977000111", 0.0, at?.let(Instant::parse))

    @Test
    fun emptyOrBrokenAnswersGiveNoFamilyAndNoInvites() {
        listOf(null, FamilyViewDto(), FamilyViewDto(FamilyDto(id = "  "), listOf(null))).forEach { dto ->
            val view = FamilyView.from(dto)
            assertNull(view.family)
            assertEquals(emptyList<FamilyInvite>(), view.invites)
        }
    }

    @Test
    fun membersAreListedWithMeFirstThenActiveThenWaiting() {
        val view = FamilyView.from(
            FamilyViewDto(
                FamilyDto(
                    id = "f-1",
                    is_owner = true,
                    members = listOf(
                        FamilyMemberDto(phone = "0900000004", status = "pending"),
                        FamilyMemberDto(phone = "0900000002", status = "active"),
                        null,
                        FamilyMemberDto(phone = " ", status = "active"),
                        FamilyMemberDto(phone = me, status = "active", is_owner = true, is_me = true)
                    )
                )
            )
        )

        val family = view.family!!
        assertTrue(family.isOwner)
        assertEquals(listOf(me, "0900000002", "0900000004"), family.members.map { it.phone })
        assertEquals(listOf(true, true, false), family.members.map { it.active })
    }

    @Test
    fun placeholderNamesAreReplacedByTheNumber() {
        val names = listOf("SmartGuard 0002", "  ", null, "Lê Văn Bình").map { name ->
            FamilyView.from(
                FamilyViewDto(FamilyDto("f-1", members = listOf(FamilyMemberDto("0900000002", name, "active"))))
            ).family!!.members.single()
        }

        assertEquals(listOf("0900 000 002", "0900 000 002", "0900 000 002", "Lê Văn Bình"), names.map { it.title })
        assertEquals(listOf("02", "02", "02", "LB"), names.map { it.mark })
    }

    @Test
    fun memberTextsFollowTheirState() {
        assertEquals("Chờ đồng ý lời mời", member("0900000004", active = false, muted = true).stateText)
        assertEquals("Bạn đã tắt thông báo từ người này", member("0900000002", muted = true).stateText)
        assertEquals("Đang trong gia đình", member(me, isMe = true, muted = true).stateText)
        assertEquals("Mời ra khỏi gia đình", member("0900000002").removeLabel)
        assertEquals("Rút lời mời", member("0900000004", active = false).removeLabel)
        assertEquals("Rút lời mời gửi 0900 000 004?", member("0900000004", active = false).removeQuestion)
        assertTrue(member("0900000002", "Bình").removeQuestion.startsWith("Mời Bình ra khỏi gia đình?"))
    }

    @Test
    fun countTextSeparatesMembersFromWaitingInvites() {
        assertEquals("1 thành viên", family(member(me, isMe = true)).countText)
        assertEquals(
            "2 thành viên · 1 lời mời đang chờ",
            family(member(me, isMe = true), member("0900000002"), member("0900000004", active = false)).countText
        )
    }

    @Test
    fun leaveQuestionNamesTheNextOwnerOrSaysTheFamilyEnds() {
        val meMember = member(me, isMe = true)
        val waiting = member("0900000004", "Dung", active = false)
        val next = member("0900000002", "Bình")

        assertTrue(family(meMember, next, isOwner = false).leaveQuestion.contains("không còn nhận và gửi cảnh báo"))
        assertTrue(family(meMember, waiting, next).leaveQuestion.contains("sẽ chuyển cho Bình"))
        assertTrue(family(meMember, waiting).leaveQuestion.contains("giải tán"))
    }

    @Test
    fun invitesNeedAFamilyAndAnOwnerAndSayWhoSentThem() {
        val invites = FamilyView.from(
            FamilyViewDto(
                invites = listOf(
                    FamilyInviteDto(owner_phone = "0900000001"),
                    FamilyInviteDto(family_id = "f-2"),
                    FamilyInviteDto("f-3", "0900000001", "An", "0900000001", "An", 2),
                    FamilyInviteDto("f-4", "0900000001", null, "0900000002", null, null)
                )
            )
        ).invites

        assertEquals(listOf("f-3", "f-4"), invites.map { it.familyId })
        assertEquals(listOf("An", "0900 000 001"), invites.map { it.inviter })
        assertEquals(listOf("2 thành viên", "0 thành viên · do 0900 000 002 mời"), invites.map { it.detail })
    }

    @Test
    fun inviteIsCheckedBeforeItIsSent() {
        val family = family(member(me, isMe = true), member("0900000002"), member("0900000004", active = false))

        assertEquals("Hãy nhập số điện thoại của người thân.", FamilyRules.checkInvite("  ", me, family))
        assertEquals("Số điện thoại phải có 10 hoặc 11 chữ số.", FamilyRules.checkInvite("09000", me, family))
        assertEquals("Số điện thoại phải có 10 hoặc 11 chữ số.", FamilyRules.checkInvite("mẹ 0900000003", me, family))
        assertEquals("Không thể tự mời chính mình.", FamilyRules.checkInvite("+84 900 000 001", me, family))
        assertEquals("Người này đã ở trong gia đình.", FamilyRules.checkInvite("0900.000.002", me, family))
        assertEquals(
            "Đã gửi lời mời cho số này, đang chờ đồng ý.",
            FamilyRules.checkInvite("0900000004", me, family)
        )
        assertNull(FamilyRules.checkInvite("0900 000 003", me, family))
        assertNull(FamilyRules.checkInvite("0900000003", me, null))
    }

    @Test
    fun aFullFamilyCannotInviteMore() {
        fun sized(count: Int) = family(*Array(count) { member("09100000%02d".format(it)) })

        assertNull(FamilyRules.checkInvite("0900000003", me, sized(FamilyRules.MAX - 1)))
        assertEquals("Gia đình đã đủ 20 người.", FamilyRules.checkInvite("0900000003", me, sized(FamilyRules.MAX)))
    }

    @Test
    fun alertsWithoutASenderAreDroppedAndTheRestStayReadable() {
        val alerts = FamilyAlert.listFrom(
            FamilyAlertsDto(
                listOf(
                    null,
                    FamilyAlertDto(alert_id = "a-0", suspicious_entity = "0977000111"),
                    FamilyAlertDto("a-1", "0900000002", "Bình", "0977000111", 12.0, "2026-12-28T03:00:00Z"),
                    FamilyAlertDto(null, "0900000003", "SmartGuard 0003", "xau.example", Double.NaN, "hôm qua")
                )
            )
        )

        assertEquals(listOf("a-1", "alert-3"), alerts.map { it.id })
        assertEquals(listOf("Bình", "0900 000 003"), alerts.map { it.who })
        assertEquals(listOf("0977 000 111", "xau.example"), alerts.map { it.entityText })
        assertEquals(listOf(12.0, null), alerts.map { it.score })
        assertEquals(listOf(Instant.parse("2026-12-28T03:00:00Z"), null), alerts.map { it.at })
        assertEquals(emptyList<FamilyAlert>(), FamilyAlert.listFrom(null))
    }

    @Test
    fun unreadCountsOnlyAlertsNewerThanTheLastLook() {
        val alerts = listOf(
            alert("a", "2026-12-28T03:00:00Z"),
            alert("b", "2026-12-28T02:00:00Z"),
            alert("c", null)
        )
        val newest = Instant.parse("2026-12-28T03:00:00Z").toEpochMilli()

        assertEquals(newest, FamilyAlert.newest(alerts))
        assertEquals(0L, FamilyAlert.newest(emptyList()))
        assertEquals(2, FamilyAlert.unread(alerts, 0L))
        assertEquals(1, FamilyAlert.unread(alerts, newest - 1))
        assertEquals(0, FamilyAlert.unread(alerts, newest))
    }

    @Test
    fun badgeHidesZeroAndCapsAtNine() {
        assertEquals(listOf(null, null, "1", "9", "9+"), listOf(-1, 0, 1, 9, 10).map(FamilyAlert::badge))
    }
}
