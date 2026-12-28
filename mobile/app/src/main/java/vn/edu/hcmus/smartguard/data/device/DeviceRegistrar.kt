package vn.edu.hcmus.smartguard.data.device

import android.content.Context
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.RegisterDevicePayload
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork

object DeviceRegistrar {
    fun sync(context: Context) {
        val app = context.applicationContext
        if (UserPrefs.getUserPhone(app) == null) return

        val pendingToken = UserPrefs.getPendingToken(app)
        runCatching {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token -> register(app, token ?: pendingToken) }
                .addOnFailureListener { register(app, pendingToken) }
        }.onFailure { register(app, pendingToken) }
    }

    fun register(context: Context, token: String?) {
        val app = context.applicationContext
        if (token.isNullOrBlank()) return
        val phone = UserPrefs.getUserPhone(app)
        if (phone == null) {
            UserPrefs.setPendingToken(app, token)
            return
        }
        CoroutineScope(Dispatchers.IO).launch {
            runCatching {
                SmartGuardNetwork.ownerApi.call(phone) { it.registerDevice(RegisterDevicePayload(user_phone = phone, fcm_token = token)) }
            }.onSuccess {
                UserPrefs.setPendingToken(app, null)
            }.onFailure {
                UserPrefs.setPendingToken(app, token)
            }
        }
    }
}
