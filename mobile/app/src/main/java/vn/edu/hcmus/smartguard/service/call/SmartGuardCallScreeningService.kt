package vn.edu.hcmus.smartguard.service.call

import android.Manifest
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.provider.ContactsContract
import android.telecom.Call
import android.telecom.CallScreeningService
import androidx.core.content.ContextCompat
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.SosTriggerPayload
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.util.runSuspendCatching

class SmartGuardCallScreeningService : CallScreeningService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onScreenCall(callDetails: Call.Details) {
        val allowCall = CallResponse.Builder().setDisallowCall(false).build()
        val responded = AtomicBoolean(false)
        fun respondOnce() {
            if (responded.compareAndSet(false, true)) {
                runCatching { respondToCall(callDetails, allowCall) }
            }
        }

        // Từ Android 10, dịch vụ lọc cuộc gọi cũng nhận cuộc gọi đi: chỉ kiểm tra cuộc gọi đến.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            callDetails.callDirection != Call.Details.DIRECTION_INCOMING
        ) {
            respondOnce()
            return
        }

        val phoneNumber = PhoneValidator.normalize(callDetails.handle?.schemeSpecificPart.orEmpty())
        if (phoneNumber.isEmpty()) {
            respondOnce()
            return
        }

        scope.launch {
            try {
                if (isNumberInContacts(phoneNumber)) return@launch

                val verdict = lookup(phoneNumber)
                // Trả lời hệ thống trước rồi mới cảnh báo, để cuộc gọi không bị treo chờ.
                respondOnce()

                if (RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)) {
                    RedAlertOverlayManager.show(
                        context = this@SmartGuardCallScreeningService,
                        entity = phoneNumber,
                        creditScore = verdict.credit_score,
                        reason = verdict.message
                    )
                    triggerSos(phoneNumber, verdict)
                }
            } finally {
                // Kể cả khi lỗi hoặc dịch vụ bị hủy giữa chừng, luôn cho cuộc gọi đi qua.
                respondOnce()
            }
        }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private suspend fun lookup(phoneNumber: String): VerificationDto =
        withTimeoutOrNull(VERIFY_TIMEOUT_MS) {
            EntityVerifier.verify(EntityVerifier.TYPE_PHONE, phoneNumber, api = SmartGuardNetwork.fastApi)
        } ?: LocalOfflineBlacklist.checkOffline(phoneNumber)

    private suspend fun triggerSos(phoneNumber: String, verdict: VerificationDto) {
        val ownerPhone = UserPrefs.getUserPhone(this) ?: return
        val location = LocationHelper.lastKnown(this)
        runSuspendCatching {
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
