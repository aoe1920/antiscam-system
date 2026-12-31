package vn.edu.hcmus.smartguard.service.notification

import android.app.Notification
import android.content.ComponentName
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.ContactsHelper
import vn.edu.hcmus.smartguard.data.local.DayStatsStore
import vn.edu.hcmus.smartguard.data.local.ReportedMessageStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AlertReason
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.domain.ReportedMessages
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.service.AutoSos

class SmartGuardNotificationListenerService : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val guard by lazy {
        val app = applicationContext
        MessageGuard(
            sosScope = AutoSos.scope,
            isInContacts = { ContactsHelper.isInContacts(app, it) },
            lookup = { type, value ->
                val owner = ownerOf(type, UserPrefs.getUserPhone(app))
                EntityVerifier.verify(
                    type,
                    value,
                    owner,
                    ownerApi = if (owner != null) SmartGuardNetwork.ownerVerifyApi else null
                )
            },
            showAlert = { source, entity, verdict ->
                val alert = RedAlert(entity, verdict.credit_score, AlertReason.of(verdict), verdict.entity_type)
                RedAlertOverlayManager.show(app, source, alert)
            },
            sendSos = { entity, verdict -> AutoSos.send(app, entity, verdict, AutoSos.FROM_MESSAGE) },
            reported = ReportedMessages(ReportedMessageStore(app)),
            onChecked = { DayStatsStore.record(app, RiskDisplay.of(it.risk_level, it.credit_score, it.is_whitelisted)) },
            retryDelaysMs = listOf(15_000L, 45_000L, 60_000L)
        )
    }

    companion object {
        private const val GMAIL = "com.google.android.gm"

        @Volatile
        var connected: Boolean = false
            private set

        val MONITORED_PACKAGES = setOf(

            "com.google.android.apps.messaging",
            "com.samsung.android.messaging",
            "com.android.mms",
            "com.oplus.mms",

            "com.zing.zalo",
            "com.facebook.orca",
            "org.telegram.messenger",
            "com.viber.voip",
            "com.whatsapp",
            GMAIL
        )

        fun ownerOf(type: String, phone: String?): String? = phone.takeIf { type != EntityVerifier.TYPE_DOMAIN }

        fun sourceOf(pkg: String): AlertSource = if (pkg == GMAIL) AlertSource.EMAIL else AlertSource.MESSAGE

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

        SessionStore.refreshIfDue()
        scope.launch { guard.handle(sourceOf(pkg), text, notification.`when`) }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        connected = true
    }

    override fun onListenerDisconnected() {
        connected = false
        super.onListenerDisconnected()
        runCatching { requestRebind(ComponentName(this, SmartGuardNotificationListenerService::class.java)) }
    }

    override fun onDestroy() {
        connected = false
        scope.cancel()
        super.onDestroy()
    }
}
