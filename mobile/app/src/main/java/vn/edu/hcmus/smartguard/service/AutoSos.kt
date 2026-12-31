package vn.edu.hcmus.smartguard.service

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.SosTriggerPayload
import vn.edu.hcmus.smartguard.data.remote.VerificationDto

object AutoSos {
    const val FROM_CALL = "HIGH_RISK_CALL_OR_TRANSFER"
    const val FROM_MESSAGE = "MESSAGE_LINK_OR_TRANSFER"
    private const val MAX_ENTITY_LENGTH = 255

    val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    suspend fun send(app: Context, entity: String, verdict: VerificationDto, incidentType: String): Boolean {
        val ownerPhone = UserPrefs.getUserPhone(app) ?: return false
        val location = LocationHelper.lastKnown(app)
        val payload = SosTriggerPayload(
            user_id = ownerPhone,
            suspicious_entity = entity.take(MAX_ENTITY_LENGTH),
            credit_score = verdict.credit_score,
            incident_type = incidentType,
            lat = location?.first,
            lng = location?.second
        )
        val response = SmartGuardNetwork.ownerSosApi.call(ownerPhone) { it.triggerSos(payload) }
        val ok = response["success"]
        if (ok is Boolean && !ok) return false
        if (ok is String && ok.equals("false", ignoreCase = true)) return false
        return true
    }
}
