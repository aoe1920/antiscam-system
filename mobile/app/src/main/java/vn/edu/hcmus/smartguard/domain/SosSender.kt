package vn.edu.hcmus.smartguard.domain

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.remote.SosTriggerPayload
import vn.edu.hcmus.smartguard.util.runSuspendCatching

const val SOS_WITHOUT_ENTITY = "Không rõ"

data class SosStatus(val sending: Boolean = false, val message: String? = null, val finishedAt: Long? = null) {
    val text: String?
        get() = finishedAt?.let {
            "Lúc ${SimpleDateFormat("HH:mm 'ngày' dd/MM", Locale.US).format(Date(it))}: $message"
        } ?: message
}

class SosSender(
    private val scope: CoroutineScope,
    private val now: () -> Long = System::currentTimeMillis,
    private val trigger: suspend (SosTriggerPayload) -> Map<String, Any>
) {
    private val _status = MutableStateFlow(SosStatus())
    val status: StateFlow<SosStatus> = _status

    fun send(userPhone: String?, entity: String, location: Pair<Double, Double>?) {
        if (_status.value.sending) return
        if (userPhone == null) {
            _status.value = SosStatus(message = "Hãy đăng nhập, hoặc lưu SĐT của bạn ở tab Gia đình, trước khi phát SOS.")
            return
        }
        _status.value = SosStatus(sending = true, message = "Đang gửi SOS… Nếu gấp, hãy gọi trực tiếp cho người thân.")
        scope.launch {
            val outcome = runSuspendCatching {
                trigger(
                    SosTriggerPayload(
                        user_id = userPhone,
                        suspicious_entity = entity.trim().take(MAX_ENTITY_LENGTH).ifEmpty { SOS_WITHOUT_ENTITY },
                        credit_score = 10.0,
                        incident_type = "MANUAL_BUTTON",
                        lat = location?.first,
                        lng = location?.second
                    )
                )
            }.fold(SosOutcome::fromResponse, SosOutcome::fromError)
            _status.value = SosStatus(message = outcome, finishedAt = now())
        }
    }

    fun clearResult() {
        val current = _status.value
        val justFinished = current.finishedAt != null && now() - current.finishedAt in 0 until MIN_READABLE_MS
        if (!current.sending && !justFinished) _status.value = SosStatus()
    }

    private companion object {
        const val MAX_ENTITY_LENGTH = 255
        const val MIN_READABLE_MS = 5_000L
    }
}
