package vn.edu.hcmus.smartguard.domain

import java.time.Instant
import vn.edu.hcmus.smartguard.data.remote.FamilyAlertsDto
import vn.edu.hcmus.smartguard.data.remote.FamilyInviteDto
import vn.edu.hcmus.smartguard.data.remote.FamilyMemberDto
import vn.edu.hcmus.smartguard.data.remote.FamilyViewDto

data class FamilyMember(
    val phone: String,
    val name: String?,
    val active: Boolean,
    val isOwner: Boolean,
    val isMe: Boolean,
    val muted: Boolean,
    val canViewMyHistory: Boolean = false,
    val sharesHistoryWithMe: Boolean = false
) {
    val title: String
        get() = name ?: PhoneFormat.format(phone)

    val mark: String
        get() = name?.let(::initialsOf) ?: phone.takeLast(2)

    val stateText: String
        get() = when {
            !active -> "Chờ đồng ý lời mời"
            muted && !isMe -> "Bạn đã tắt thông báo từ người này"
            else -> "Đang trong gia đình"
        }

    val removeLabel: String
        get() = if (active) "Mời ra khỏi gia đình" else "Rút lời mời"

    val removeQuestion: String
        get() = if (active) {
            "Mời $title ra khỏi gia đình? Người này sẽ không còn nhận cảnh báo của cả nhà."
        } else {
            "Rút lời mời gửi $title?"
        }
}

data class Family(val id: String, val isOwner: Boolean, val members: List<FamilyMember>) {
    val nextOwner: FamilyMember?
        get() = members.firstOrNull { !it.isMe && it.active }

    val countText: String
        get() {
            val active = members.count { it.active }
            val pending = members.size - active
            return if (pending > 0) "$active thành viên · $pending lời mời đang chờ" else "$active thành viên"
        }

    val leaveQuestion: String
        get() = when {
            !isOwner -> "Rời gia đình? Bạn sẽ không còn nhận và gửi cảnh báo cho cả nhà."
            nextOwner != null -> "Rời gia đình? Quyền chủ gia đình sẽ chuyển cho ${nextOwner?.title}."
            else -> "Rời gia đình? Gia đình sẽ giải tán và các lời mời đang chờ bị huỷ."
        }
}

data class FamilyInvite(
    val familyId: String,
    val ownerPhone: String,
    val ownerName: String?,
    val invitedByPhone: String?,
    val invitedByName: String?,
    val memberCount: Int
) {
    val inviter: String
        get() = ownerName ?: PhoneFormat.format(ownerPhone)

    val mark: String
        get() = ownerName?.let(::initialsOf) ?: ownerPhone.takeLast(2)

    val detail: String
        get() {
            val by = invitedByPhone?.takeIf { it != ownerPhone }?.let { invitedByName ?: PhoneFormat.format(it) }
            return "$memberCount thành viên" + if (by == null) "" else " · do $by mời"
        }
}

data class FamilyView(val family: Family?, val invites: List<FamilyInvite>) {
    companion object {
        fun from(dto: FamilyViewDto?): FamilyView {
            val invites = dto?.invites.orEmpty().mapNotNull { it?.toInvite() }
            val id = dto?.family?.id.clean() ?: return FamilyView(null, invites)
            val members = dto?.family?.members.orEmpty().mapNotNull { it?.toMember() }.sortedBy {
                when {
                    it.isMe -> 0
                    it.active -> 1
                    else -> 2
                }
            }
            return FamilyView(Family(id, dto?.family?.is_owner == true, members), invites)
        }
    }
}

data class FamilyAlert(
    val id: String,
    val phone: String,
    val name: String?,
    val entity: String,
    val score: Double?,
    val at: Instant?
) {
    val who: String
        get() = name ?: PhoneFormat.format(phone)

    val entityText: String
        get() = if (FamilyRules.isPhone(entity)) PhoneFormat.format(entity) else entity

    companion object {
        fun listFrom(dto: FamilyAlertsDto?): List<FamilyAlert> = dto?.alerts.orEmpty().mapIndexedNotNull { index, row ->
            val phone = row?.user_phone.clean() ?: return@mapIndexedNotNull null
            FamilyAlert(
                id = row?.alert_id.clean() ?: "alert-$index",
                phone = phone,
                name = personName(row?.full_name),
                entity = row?.suspicious_entity.clean().orEmpty(),
                score = row?.credit_score?.takeIf { it.isFinite() },
                at = ServerTime.parse(row?.sent_time)
            )
        }

        fun newest(alerts: List<FamilyAlert>): Long = alerts.maxOfOrNull { it.at?.toEpochMilli() ?: 0L } ?: 0L

        fun unread(alerts: List<FamilyAlert>, seenAt: Long): Int = alerts.count { it.at != null && it.at.toEpochMilli() > seenAt }

        fun badge(count: Int): String? = when {
            count <= 0 -> null
            count > 9 -> "9+"
            else -> "$count"
        }
    }
}

object FamilyRules {
    const val MAX = 20
    private val PHONE = Regex("^0\\d{9,10}$")

    fun isPhone(text: String): Boolean = PHONE.matches(text)

    fun checkInvite(draft: String, myPhone: String, family: Family?): String? {
        val raw = draft.trim()
        if (raw.isEmpty()) return "Hãy nhập số điện thoại của người thân."
        val phone = PhoneValidator.normalize(raw)
        if (!isPhone(phone)) return "Số điện thoại phải có 10 hoặc 11 chữ số."
        if (phone == PhoneValidator.normalize(myPhone)) return "Không thể tự mời chính mình."
        val existing = family?.members?.firstOrNull { PhoneValidator.normalize(it.phone) == phone }
        if (existing != null) {
            return if (existing.active) "Người này đã ở trong gia đình." else "Đã gửi lời mời cho số này, đang chờ đồng ý."
        }
        if (family != null && family.members.size >= MAX) return "Gia đình đã đủ $MAX người."
        return null
    }
}

private val PLACEHOLDER_NAME = Regex("^SmartGuard \\d{4}$")

private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

internal fun personName(raw: String?): String? = raw.clean()?.takeUnless { PLACEHOLDER_NAME.matches(it) }

private fun FamilyMemberDto.toMember(): FamilyMember? = phone.clean()?.let {
    FamilyMember(
        phone = it,
        name = personName(full_name),
        active = status == "active",
        isOwner = is_owner == true,
        isMe = is_me == true,
        muted = muted == true,
        canViewMyHistory = can_view_my_history == true,
        sharesHistoryWithMe = shares_history_with_me == true
    )
}

private fun FamilyInviteDto.toInvite(): FamilyInvite? {
    val id = family_id.clean() ?: return null
    val owner = owner_phone.clean() ?: return null
    return FamilyInvite(id, owner, personName(owner_name), invited_by_phone.clean(), personName(invited_by_name), member_count ?: 0)
}
