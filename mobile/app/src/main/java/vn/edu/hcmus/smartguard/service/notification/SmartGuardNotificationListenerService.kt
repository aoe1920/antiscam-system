package vn.edu.hcmus.smartguard.service.notification

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.VerifyEntityPayload
import vn.edu.hcmus.smartguard.domain.EntityExtractor

class SmartGuardNotificationListenerService : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val recentlyChecked = ConcurrentHashMap<String, Long>()

    private val monitoredPackages = setOf(
        "com.zing.zalo",
        "com.facebook.orca",
        "com.google.android.apps.messaging",
        "com.google.android.gm"
    )

    companion object {
        private const val DEDUP_WINDOW_MS = 5 * 60 * 1000L

        fun extractIdentifiersOnly(rawText: String): List<Pair<String, String>> =
            EntityExtractor.extractIdentifiersOnly(rawText)
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val pkg = sbn?.packageName ?: return
        if (pkg !in monitoredPackages) return

        val extras = sbn.notification?.extras ?: return
        val text = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
            ?: extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        if (text.isBlank()) return

        val extracted = extractIdentifiersOnly(text).filter { shouldCheck(it.second) }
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

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun shouldCheck(entityValue: String): Boolean {
        val now = System.currentTimeMillis()
        recentlyChecked.entries.removeIf { now - it.value > DEDUP_WINDOW_MS }
        return recentlyChecked.putIfAbsent(entityValue, now) == null
    }
}
