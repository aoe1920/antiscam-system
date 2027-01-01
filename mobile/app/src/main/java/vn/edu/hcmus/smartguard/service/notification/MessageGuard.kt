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
    private val onChecked: (VerificationDto) -> Unit = {},
    private val retryDelaysMs: List<Long> = emptyList(),
    private val delayFn: suspend (Long) -> Unit = { kotlinx.coroutines.delay(it) }
) {
    private class Check(val at: Long) {
        val messages: MutableSet<Long> = ConcurrentHashMap.newKeySet()

        @Volatile
        var sosSent = false
    }

    private val checks = ConcurrentHashMap<String, Check>()

    suspend fun handle(source: AlertSource, text: String, sentAt: Long) {
        val lines = text.lines().map { it.trim() }.filter { it.isNotEmpty() }
        val found = EntityExtractor.extractIdentifiersOnly(text)
        val linesForValue = mutableMapOf<String, List<String>>()
        for (line in lines) {
            for ((_, value) in EntityExtractor.extractIdentifiersOnly(line)) {
                linesForValue[value] = (linesForValue[value].orEmpty() + line).distinct()
            }
        }
        val candidates = found.filter { (_, value) ->
            if (reported.contains(value, sentAt)) return@filter false
            val matchingLines = linesForValue[value].orEmpty()
            if (matchingLines.isNotEmpty() && matchingLines.all { reported.containsLine(value, it) }) {
                return@filter false
            }
            claim(value, sentAt)
        }
        var sosLaunched = false
        for ((type, value) in candidates) {
            if (type == EntityVerifier.TYPE_PHONE && runCatching { isInContacts(value) }.getOrDefault(false)) continue

            val verdict = runSuspendCatching { lookup(type, value) }.getOrNull()
            if (verdict == null || RiskPolicy.isUnverified(verdict.risk_level)) checks.remove(value)
            if (verdict != null) runCatching { onChecked(verdict) }
            if (verdict == null || !RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)) continue

            if (!sosLaunched) {
                sosLaunched = true
                sosScope.launch {
                    val sent = runSuspendCatching { sendSos(value, verdict) }.getOrDefault(false)
                    if (sent) {
                        found.forEach { remember(it.second, sentAt, linesForValue[it.second].orEmpty()) }
                    } else {
                        // Do not suppress retries when initial SOS fails due to network, 429 or success=false.
                        candidates.forEach { checks.remove(it.second) }
                        scheduleRetries(value, verdict, found, sentAt, linesForValue)
                    }
                }
            }
            runCatching { showAlert(source, value, verdict) }
        }
    }

    private fun scheduleRetries(
        value: String,
        verdict: VerificationDto,
        found: List<Pair<String, String>>,
        sentAt: Long,
        linesForValue: Map<String, List<String>>
    ) {
        if (retryDelaysMs.isEmpty()) return
        sosScope.launch {
            for (waitMs in retryDelaysMs) {
                delayFn(waitMs)
                if (checks[value]?.sosSent == true || reported.contains(value, sentAt)) return@launch
                val ok = runSuspendCatching { sendSos(value, verdict) }.getOrDefault(false)
                if (ok) {
                    found.forEach { remember(it.second, sentAt, linesForValue[it.second].orEmpty()) }
                    return@launch
                }
            }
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

    private fun remember(value: String, sentAt: Long, lines: List<String>) {
        val check = checks[value]
        check?.sosSent = true
        (check?.messages.orEmpty() + sentAt).forEach { reported.add(listOf(value), it) }
        if (sentAt > 0L && lines.isNotEmpty()) reported.addLines(value, lines)
    }

    private companion object {
        const val DEDUP_WINDOW_MS = 5 * 60 * 1000L
    }
}
