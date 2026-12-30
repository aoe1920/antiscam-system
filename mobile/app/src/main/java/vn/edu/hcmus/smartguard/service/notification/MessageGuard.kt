package vn.edu.hcmus.smartguard.service.notification

import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.EntityExtractor
import vn.edu.hcmus.smartguard.domain.ReportedMessages
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.util.runSuspendCatching

class MessageGuard(
    private val sosScope: CoroutineScope,
    private val isInContacts: (String) -> Boolean,
    private val lookup: suspend (String, String) -> VerificationDto,
    private val showAlert: (AlertSource, String, VerificationDto) -> Unit,
    private val sendSos: suspend (String, VerificationDto) -> Boolean,
    private val reported: ReportedMessages,
    private val now: () -> Long = System::currentTimeMillis,
    private val onChecked: (VerificationDto) -> Unit = {}
) {
    private class Check(val at: Long) {
        val messages: MutableSet<Long> = ConcurrentHashMap.newKeySet()

        @Volatile
        var sosSent = false
    }

    private val checks = ConcurrentHashMap<String, Check>()

    suspend fun handle(source: AlertSource, text: String, sentAt: Long) {
        val found = EntityExtractor.extractIdentifiersOnly(text)
        var sosSent = false
        for ((type, value) in found.filter { !reported.contains(it.second, sentAt) && claim(it.second, sentAt) }) {
            if (type == EntityVerifier.TYPE_PHONE && runCatching { isInContacts(value) }.getOrDefault(false)) continue

            val verdict = runSuspendCatching { lookup(type, value) }.getOrNull()
            if (verdict == null || RiskPolicy.isUnverified(verdict.risk_level)) checks.remove(value)
            if (verdict != null) runCatching { onChecked(verdict) }
            if (verdict == null || !RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)) continue

            if (!sosSent) {
                sosSent = true
                sosScope.launch {
                    val sent = runSuspendCatching { sendSos(value, verdict) }.getOrDefault(false)
                    if (sent) found.forEach { remember(it.second, sentAt) }
                }
            }
            runCatching { showAlert(source, value, verdict) }
        }
    }

    private fun claim(value: String, sentAt: Long): Boolean {
        val time = now()
        checks.entries.removeIf { time - it.value.at > DEDUP_WINDOW_MS }
        val mine = Check(time)
        val check = checks.putIfAbsent(value, mine) ?: mine
        check.messages += sentAt
        if (check.sosSent) reported.add(listOf(value), sentAt)
        return check === mine
    }

    private fun remember(value: String, sentAt: Long) {
        val check = checks[value]
        check?.sosSent = true
        (check?.messages.orEmpty() + sentAt).forEach { reported.add(listOf(value), it) }
    }

    private companion object {
        const val DEDUP_WINDOW_MS = 5 * 60 * 1000L
    }
}
