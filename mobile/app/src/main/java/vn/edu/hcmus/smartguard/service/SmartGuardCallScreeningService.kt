package vn.edu.hcmus.smartguard.service

import android.database.Cursor
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.provider.ContactsContract
import android.telecom.Call
import android.telecom.CallScreeningService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.SosTriggerPayload
import vn.edu.hcmus.smartguard.data.VerifyEntityPayload

/**
 * Dịch vụ giám sát cuộc gọi số lạ ngoài danh bạ (FR-1.1, FR-1.3, FR-1.4, TC-05, TC-06, TC-07).
 */
class SmartGuardCallScreeningService : CallScreeningService() {

    private val scope = CoroutineScope(Dispatchers.IO)

    override fun onScreenCall(callDetails: Call.Details) {
        val phoneNumber = callDetails.handle?.schemeSpecificPart?.replace("+84", "0")?.trim().orEmpty()

        // TC-06: Bỏ qua hoàn toàn cuộc gọi từ số đã lưu trong danh bạ, không làm trễ cuộc gọi
        if (phoneNumber.isEmpty() || isNumberInContacts(phoneNumber)) {
            respondToCall(callDetails, CallResponse.Builder().build())
            return
        }

        scope.launch {
            val verdict = try {
                val res = SmartGuardNetwork.api.verifyEntity(
                    VerifyEntityPayload(entity_type = "phone_number", value = phoneNumber)
                )
                res.data ?: LocalOfflineBlacklist.checkOffline(phoneNumber)
            } catch (_: Exception) {
                // TC-07: Khi mất kết nối mạng, tra danh sách đen cục bộ và gắn nhãn chưa xác thực
                LocalOfflineBlacklist.checkOffline(phoneNumber)
            }

            // TC-05 & TC-10: Kích hoạt biểu ngữ đỏ + âm cảnh báo + SOS nếu CRITICAL hoặc CS < 25
            if (verdict.risk_level == "CRITICAL" || verdict.credit_score < 25.0 || verdict.trigger_sos) {
                playEmergencyWarningTone()
                AlertOverlayState.emitRedAlert(
                    entity = phoneNumber,
                    creditScore = verdict.credit_score,
                    reason = verdict.message
                )
                runCatching {
                    SmartGuardNetwork.api.triggerSos(
                        SosTriggerPayload(
                            user_id = "0912345678",
                            suspicious_entity = phoneNumber,
                            credit_score = verdict.credit_score
                        )
                    )
                }
            }

            // Không tự động ngắt cuộc gọi mà hiển thị cảnh báo đè màn hình để người dùng quyết định
            respondToCall(callDetails, CallResponse.Builder().setDisallowCall(false).build())
        }
    }

    private fun isNumberInContacts(phone: String): Boolean {
        val uri = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(phone))
        var cursor: Cursor? = null
        return try {
            cursor = contentResolver.query(uri, arrayOf(ContactsContract.PhoneLookup._ID), null, null, null)
            cursor != null && cursor.moveToFirst()
        } catch (_: SecurityException) {
            false
        } finally {
            cursor?.close()
        }
    }

    private fun playEmergencyWarningTone() {
        runCatching {
            val audioManager = getSystemService(AUDIO_SERVICE) as? AudioManager
            // TC-07: Tôn trọng quyền âm thanh hệ điều hành khi máy ở chế độ im lặng
            if (audioManager?.ringerMode != AudioManager.RINGER_MODE_SILENT) {
                ToneGenerator(AudioManager.STREAM_ALARM, 90).startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 600)
            }
        }
    }
}

object AlertOverlayState {
    @Volatile
    var latestBannerMessage: String? = null

    fun emitRedAlert(entity: String, creditScore: Double, reason: String) {
        latestBannerMessage = "CẢNH BÁO ĐỎ: $entity (Điểm tín nhiệm: $creditScore/100) — $reason"
    }
}
