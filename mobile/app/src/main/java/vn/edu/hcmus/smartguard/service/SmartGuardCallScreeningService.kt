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
import vn.edu.hcmus.smartguard.data.UserPrefs
import vn.edu.hcmus.smartguard.data.VerifyEntityPayload


class SmartGuardCallScreeningService : CallScreeningService() {

    private val scope = CoroutineScope(Dispatchers.IO)

    override fun onScreenCall(callDetails: Call.Details) {
        val phoneNumber = callDetails.handle?.schemeSpecificPart?.replace("+84", "0")?.trim().orEmpty()


        if (phoneNumber.isEmpty() || isNumberInContacts(phoneNumber)) {
            respondToCall(callDetails, CallResponse.Builder().build())
            return
        }

        scope.launch {
            val verdict = try {
                val res = SmartGuardNetwork.fastApi.verifyEntity(
                    VerifyEntityPayload(entity_type = "phone_number", value = phoneNumber)
                )
                res.data ?: LocalOfflineBlacklist.checkOffline(phoneNumber)
            } catch (_: Exception) {

                LocalOfflineBlacklist.checkOffline(phoneNumber)
            }


            if (verdict.risk_level == "CRITICAL" || verdict.credit_score < 25.0 || verdict.trigger_sos) {
                playEmergencyWarningTone()
                RedAlertOverlayManager.show(
                    context = this@SmartGuardCallScreeningService,
                    entity = phoneNumber,
                    creditScore = verdict.credit_score,
                    reason = verdict.message
                )
                val ownerPhone = UserPrefs.getUserPhone(this@SmartGuardCallScreeningService)
                if (ownerPhone != null) {
                    runCatching {
                        SmartGuardNetwork.api.triggerSos(
                            SosTriggerPayload(
                                user_id = ownerPhone,
                                suspicious_entity = phoneNumber,
                                credit_score = verdict.credit_score
                            )
                        )
                    }
                }
            }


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
