package vn.edu.hcmus.smartguard.alert

import vn.edu.hcmus.smartguard.domain.PhoneFormat
import vn.edu.hcmus.smartguard.domain.PhoneValidator

object SosMessage {
    private const val NO_NAME = "Người thân"

    fun forGuardian(userId: String?, senderName: String? = null): String =
        "${person(userId, senderName)} vừa gặp đối tượng nguy hiểm."

    fun pressedByHand(userId: String?, senderName: String?): String =
        "${person(userId, senderName)} vừa bấm SOS. Hãy gọi lại ngay."

    private fun person(userId: String?, senderName: String?): String {
        val name = SosPush.sanitizeSenderName(senderName) ?: NO_NAME
        val phone = userId.orEmpty().trim()
        return if (PhoneValidator.isValid(phone)) "$name (${PhoneFormat.format(phone)})" else name
    }
}
