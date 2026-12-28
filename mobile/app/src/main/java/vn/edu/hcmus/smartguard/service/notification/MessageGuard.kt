package vn.edu.hcmus.smartguard.service.notification

import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.EntityExtractor
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.util.runSuspendCatching

class MessageGuard(
    private val sosScope: CoroutineScope,
    private val isInContacts: (String) -> Boolean,
    private val lookup: suspend (String, String) -> VerificationDto,
    private val showAlert: (AlertSource, String, VerificationDto) -> Unit,
    private val sendSos: suspend (String, VerificationDto) -> Unit,
    private val now: () -> Long = System::currentTimeMillis,
    private val onChecked: (VerificationDto) -> Unit = {}
) {
    private val checkedAt = ConcurrentHashMap<String, Long>()

    suspend fun handle(source: AlertSource, text: String) {
        var sosSent = false
        for ((type, value) in EntityExtractor.extractIdentifiersOnly(text).filter { claim(it.second) }) {
            if (type == EntityVerifier.TYPE_PHONE && runCatching { isInContacts(value) }.getOrDefault(false)) continue

            val verdict = runSuspendCatching { lookup(type, value) }.getOrNull()
            if (verdict == null || RiskPolicy.isUnverified(verdict.risk_level)) checkedAt.remove(value)
            if (verdict != null) runCatching { onChecked(verdict) }
            if (verdict == null || !RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)) continue

            if (!sosSent) {
                sosSent = true
                sosScope.launch { runSuspendCatching { sendSos(value, verdict) } }
            }
            runCatching { showAlert(source, value, verdict) }
        }
    }

    private fun claim(value: String): Boolean {
        val time = now()
        checkedAt.entries.removeIf { time - it.value > DEDUP_WINDOW_MS }
        return checkedAt.putIfAbsent(value, time) == null
    }

    private companion object {
        const val DEDUP_WINDOW_MS = 5 * 60 * 1000L
    }
}
