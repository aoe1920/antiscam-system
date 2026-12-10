package vn.edu.hcmus.smartguard.service

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.VerifyEntityPayload


class SmartGuardNotificationListenerService : NotificationListenerService() {

    private val scope = CoroutineScope(Dispatchers.IO)

    private val monitoredPackages = setOf(
        "com.zing.zalo",
        "com.facebook.orca",
        "com.google.android.apps.messaging",
        "com.google.android.gm"
    )

    companion object {
        private val PHONE_REGEX = Regex("\\b(?:0|\\+84)(?:3|5|7|8|9)\\d{8}\\b")
        private val BANK_ACCOUNT_REGEX = Regex("\\b\\d{8,16}\\b")
        private val URL_REGEX = Regex("https?://[^\\s<>\"')]+")


        fun extractIdentifiersOnly(rawText: String): List<Pair<String, String>> {
            val phones = PHONE_REGEX.findAll(rawText).map { it.value.replace("+84", "0") }.toSet()
            val accounts = BANK_ACCOUNT_REGEX.findAll(rawText)
                .map { it.value }
                .filter { it !in phones }
                .toSet()
            val urls = URL_REGEX.findAll(rawText).map { it.value }.toSet()

            val entities = mutableListOf<Pair<String, String>>()
            phones.forEach { entities.add("phone_number" to it) }
            accounts.forEach { entities.add("bank_account" to it) }
            urls.forEach { entities.add("domain" to it) }
            return entities
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val pkg = sbn?.packageName ?: return
        if (pkg !in monitoredPackages) return

        val extras = sbn.notification?.extras ?: return
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        if (text.isBlank()) return

        val extracted = extractIdentifiersOnly(text)

        if (extracted.isEmpty()) return

        scope.launch {
            for ((entityType, entityValue) in extracted) {
                runCatching {
                    val res = SmartGuardNetwork.api.verifyEntity(
                        VerifyEntityPayload(entity_type = entityType, value = entityValue)
                    )
                    val verdict = res.data
                    if (verdict != null && (verdict.risk_level == "CRITICAL" || verdict.credit_score < 25.0)) {
                        RedAlertOverlayManager.show(
                            context = this@SmartGuardNotificationListenerService,
                            entity = entityValue,
                            creditScore = verdict.credit_score,
                            reason = verdict.message
                        )
                    }
                }
            }
        }
    }
}
