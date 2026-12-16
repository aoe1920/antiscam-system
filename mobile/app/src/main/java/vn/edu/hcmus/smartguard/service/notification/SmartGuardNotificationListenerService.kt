package vn.edu.hcmus.smartguard.service.notification

import android.app.Notification
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.ContactsHelper
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.domain.EntityExtractor
import vn.edu.hcmus.smartguard.domain.RiskPolicy

class SmartGuardNotificationListenerService : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val recentlyChecked = ConcurrentHashMap<String, Long>()

    companion object {
        private const val DEDUP_WINDOW_MS = 5 * 60 * 1000L

        /**
         * Đã chốt 16/12: đọc SMS + OTT phổ biến (kể cả Telegram/Viber/WhatsApp). Chỉ trích SĐT/STK/URL
         * tại máy, không gửi nội dung tin nhắn. Gmail dễ sinh tra cứu thừa (bản tin, quảng cáo).
         */
        val MONITORED_PACKAGES = setOf(
            // Tin nhắn SMS mặc định của các hãng phổ biến
            "com.google.android.apps.messaging",
            "com.samsung.android.messaging",
            "com.android.mms",
            "com.oplus.mms",
            // OTT và email
            "com.zing.zalo",
            "com.facebook.orca",
            "org.telegram.messenger",
            "com.viber.voip",
            "com.whatsapp",
            "com.google.android.gm"
        )

        fun extractIdentifiersOnly(rawText: String): List<Pair<String, String>> =
            EntityExtractor.extractIdentifiersOnly(rawText)

        /** Gộp tiêu đề (thường là SĐT người gửi SMS lạ), nội dung, nội dung dài và các dòng hộp thư. */
        fun collectText(extras: Bundle): String {
            val parts = mutableListOf<String>()
            extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.let(parts::add)
            extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.let(parts::add)
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.let(parts::add)
            extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.forEach { line ->
                line?.toString()?.let(parts::add)
            }
            return parts.map { it.trim() }.filter { it.isNotEmpty() }.distinct().joinToString("\n")
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val pkg = sbn?.packageName ?: return
        if (pkg !in MONITORED_PACKAGES) return
        val notification = sbn.notification ?: return
        if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

        val text = collectText(notification.extras ?: return)
        if (text.isBlank()) return

        val extracted = extractIdentifiersOnly(text).filter { shouldCheck(it.second) }
        if (extracted.isEmpty()) return

        scope.launch {
            for ((entityType, entityValue) in extracted) {
                // Số trong danh bạ (người thân, bạn bè) không gửi lên máy chủ, giống lọc cuộc gọi.
                if (entityType == EntityVerifier.TYPE_PHONE &&
                    ContactsHelper.isInContacts(this@SmartGuardNotificationListenerService, entityValue)
                ) {
                    continue
                }
                // Mất mạng thì EntityVerifier rơi về danh sách đen cục bộ (offline_blacklist.json).
                val verdict = EntityVerifier.verify(entityType, entityValue)
                if (RiskPolicy.isUnverified(verdict.risk_level)) {
                    // Chưa có kết quả thật: bỏ đánh dấu để lần thông báo sau kiểm tra lại ngay.
                    recentlyChecked.remove(entityValue)
                }
                if (RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)) {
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
