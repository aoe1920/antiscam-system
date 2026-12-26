package vn.edu.hcmus.smartguard.service.call

import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.util.runSuspendCatching

class IncomingCallGuard(
    private val sosScope: CoroutineScope,
    private val isInContacts: (String) -> Boolean,
    private val lookup: suspend (String) -> VerificationDto,
    private val offline: (String) -> VerificationDto,
    private val showAlert: (String, VerificationDto) -> Unit,
    private val sendSos: suspend (String, VerificationDto) -> Unit,
    private val timeoutMs: Long = 3_500L,
    private val onChecked: (VerificationDto) -> Unit = {}
) {
    suspend fun handle(rawNumber: String, respond: () -> Unit) {
        val responded = AtomicBoolean(false)
        fun respondOnce() {
            if (responded.compareAndSet(false, true)) runCatching(respond)
        }
        try {
            val number = PhoneValidator.normalize(rawNumber)
            if (number.isEmpty()) return
            if (runCatching { isInContacts(number) }.getOrDefault(false)) return
            val verdict = withTimeoutOrNull(timeoutMs) { runSuspendCatching { lookup(number) }.getOrNull() }
                ?: runCatching { offline(number) }.getOrNull()
            respondOnce()
            if (verdict != null && RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)) {
                sosScope.launch { runSuspendCatching { sendSos(number, verdict) } }
                runCatching { showAlert(number, verdict) }
            }
            if (verdict != null) runCatching { onChecked(verdict) }
        } finally {
            respondOnce()
        }
    }
}
