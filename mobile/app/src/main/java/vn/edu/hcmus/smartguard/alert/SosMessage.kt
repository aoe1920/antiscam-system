package vn.edu.hcmus.smartguard.alert

import vn.edu.hcmus.smartguard.domain.PhoneFormat
import vn.edu.hcmus.smartguard.domain.PhoneValidator

object SosMessage {
    private const val NO_NAME = "Người thân"
    private const val MAX_NAME_LENGTH = 60
    private val INVISIBLE = Regex("[\\s\\p{Cc}\\p{Cf}]+")

    fun forGuardian(userId: String?, senderName: String?): String =
        "${person(userId, senderName)} vừa gặp đối tượng nguy hiểm."

    private fun person(userId: String?, senderName: String?): String {
        val name = senderName.orEmpty().replace(INVISIBLE, " ").trim().take(MAX_NAME_LENGTH).trim().ifEmpty { NO_NAME }
        val phone = userId.orEmpty().trim()
        return if (PhoneValidator.isValid(phone)) "$name (${PhoneFormat.format(phone)})" else name
    }
}
