package vn.edu.hcmus.smartguard.domain

import vn.edu.hcmus.smartguard.data.remote.OldLinkDto
import vn.edu.hcmus.smartguard.data.remote.OldLinksDto

object OldLinks {
    const val SIGNED_OUT =
        "Bạn từng liên kết người bảo hộ? Liên kết đã xác nhận vẫn nhận SOS như trước. Đăng nhập rồi mời người thân vào gia đình để dùng cách mới."

    private class Link(val phone: String, val name: String, val confirmed: Boolean)

    fun notes(dto: OldLinksDto?, family: Family?): List<String> {
        val links = (dto?.guardians.orEmpty() + dto?.wards.orEmpty())
            .mapNotNull { it?.toLink() }
            .groupBy { it.phone }
            .map { (_, same) -> same.firstOrNull { it.confirmed } ?: same.first() }
        val home = family?.members.orEmpty().map { it.phone }.toSet()
        val confirmed = links.filter { it.confirmed }
        val outside = confirmed.filter { it.phone !in home }
        val unconfirmed = links.filter { !it.confirmed && it.phone !in home }
        return buildList {
            if (confirmed.isNotEmpty()) {
                add(
                    "Bạn còn liên kết bảo hộ kiểu cũ với ${names(confirmed)}. SOS qua liên kết này vẫn gửi như trước, " +
                        "kể cả khi đã tắt thông báo trong gia đình." +
                        if (outside.isEmpty()) "" else " ${invite(outside, family)} để cả nhà cùng nhận cảnh báo."
                )
            }
            if (unconfirmed.isNotEmpty()) {
                add(
                    "Lời mời bảo hộ kiểu cũ với ${names(unconfirmed)} chưa được xác nhận nên không gửi SOS. " +
                        "${invite(unconfirmed, family)} thay cho lời mời đó."
                )
            }
        }
    }

    private fun invite(people: List<Link>, family: Family?): String {
        val start = if (family == null || family.isOwner) "Hãy mời" else "Nhờ chủ gia đình mời"
        return "$start ${names(people)} vào gia đình"
    }

    private fun names(people: List<Link>): String = when (people.size) {
        1 -> people.first().name
        else -> people.dropLast(1).joinToString(", ") { it.name } + " và " + people.last().name
    }

    private fun OldLinkDto.toLink(): Link? {
        val number = phone?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val name = personName(full_name) ?: PhoneFormat.format(number)
        return Link(number, name, is_confirmed == true)
    }
}
