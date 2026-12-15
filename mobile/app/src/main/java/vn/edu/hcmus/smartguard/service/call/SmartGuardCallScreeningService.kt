package vn.edu.hcmus.smartguard.service.call

import android.Manifest
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.provider.ContactsContract
import android.telecom.Call
import android.telecom.CallScreeningService
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import vn.edu.hcmus.smartguard.alert.AlertSound
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.SosTriggerPayload
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.data.remote.VerifyEntityPayload
import vn.edu.hcmus.smartguard.domain.PhoneValidator

class SmartGuardCallScreeningService : CallScreeningService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onScreenCall(callDetails: Call.Details) {
        val phoneNumber = PhoneValidator.normalize(callDetails.handle?.schemeSpecificPart.orEmpty())
        val allowCall = CallResponse.Builder().setDisallowCall(false).build()

        if (phoneNumber.isEmpty() || isNumberInContacts(phoneNumber)) {
            respondToCall(callDetails, allowCall)
            return
        }

        scope.launch {
            val verdict = lookup(phoneNumber)

            respondToCall(callDetails, allowCall)

            if (isDangerous(verdict)) {
                AlertSound.play(this@SmartGuardCallScreeningService)
                RedAlertOverlayManager.show(
                    context = this@SmartGuardCallScreeningService,
                    entity = phoneNumber,
                    creditScore = verdict.credit_score,
                    reason = verdict.message
                )
                val ownerPhone = UserPrefs.getUserPhone(this@SmartGuardCallScreeningService)
                if (ownerPhone != null) {
                    val location = LocationHelper.lastKnown(this@SmartGuardCallScreeningService)
                    runCatching {
                        SmartGuardNetwork.api.triggerSos(
                            SosTriggerPayload(
                                user_id = ownerPhone,
                                suspicious_entity = phoneNumber,
                                credit_score = verdict.credit_score,
                                lat = location?.first,
                                lng = location?.second
                            )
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

    private suspend fun lookup(phoneNumber: String): VerificationDto {
        return try {
            withTimeout(VERIFY_TIMEOUT_MS) {
                SmartGuardNetwork.fastApi.verifyEntity(
                    VerifyEntityPayload(entity_type = "phone_number", value = phoneNumber)
                ).data
            } ?: LocalOfflineBlacklist.checkOffline(phoneNumber)
        } catch (_: Exception) {
            LocalOfflineBlacklist.checkOffline(phoneNumber)
        }
    }

    private fun isDangerous(verdict: VerificationDto): Boolean =
        verdict.risk_level == "CRITICAL" || verdict.credit_score < 25.0 || verdict.trigger_sos

    private fun isNumberInContacts(phone: String): Boolean {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }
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

    private companion object {
        const val VERIFY_TIMEOUT_MS = 3_500L
    }
}
