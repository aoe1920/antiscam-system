package vn.edu.hcmus.smartguard.data.device

import android.content.Context
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import vn.edu.hcmus.smartguard.BuildConfig
import vn.edu.hcmus.smartguard.data.local.DeviceIdStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.RegisterDevicePayload
import vn.edu.hcmus.smartguard.data.remote.SmartGuardApiService
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.UnregisterDevicePayload
import vn.edu.hcmus.smartguard.domain.PendingUnregister
import vn.edu.hcmus.smartguard.domain.UnregisterQueue
import vn.edu.hcmus.smartguard.domain.UnregisterStorage
import vn.edu.hcmus.smartguard.util.runSuspendCatching

object DeviceRegistrar {
    private val CAPABILITIES = listOf("FAMILY_INVITE")
    private const val QUEUE_FILE = "smartguard_unregister_queue"
    private const val KEY_QUEUE = "entries"

    private fun queue(context: Context): UnregisterQueue {
        val prefs = context.applicationContext.getSharedPreferences(QUEUE_FILE, Context.MODE_PRIVATE)
        return UnregisterQueue(object : UnregisterStorage {
            override fun read(): String? = prefs.getString(KEY_QUEUE, null)
            override fun write(raw: String) {
                prefs.edit().putString(KEY_QUEUE, raw).apply()
            }
        })
    }

    private fun apiWithToken(token: String): SmartGuardApiService {
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val req = chain.request().newBuilder().header("Authorization", "Bearer $token").build()
            chain.proceed(req)
        }.build()
        return Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(SmartGuardApiService::class.java)
    }

    fun sync(context: Context) {
        val app = context.applicationContext
        flushPendingUnregisters(app)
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
        val deviceId = DeviceIdStore.getOrCreate(app)
        CoroutineScope(Dispatchers.IO).launch {
            runCatching {
                SmartGuardNetwork.ownerApi.call(phone) {
                    it.registerDevice(
                        RegisterDevicePayload(
                            user_phone = phone,
                            fcm_token = token,
                            device_id = deviceId,
                            capabilities = CAPABILITIES
                        )
                    )
                }
            }.onSuccess {
                UserPrefs.setPendingToken(app, null)
            }.onFailure {
                UserPrefs.setPendingToken(app, token)
            }
        }
    }

    fun unregisterOnLogout(context: Context, onCleared: () -> Unit = {}) {
        val app = context.applicationContext
        val session = SessionStore.session.value
        val phone = session?.user?.phone?.takeIf { !it.startsWith("gg_") } ?: UserPrefs.getUserPhone(app)
        val authToken = session?.token
        SessionStore.clear()
        onCleared()
        if (phone.isNullOrBlank() || authToken.isNullOrBlank()) return

        runCatching {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { fcmToken ->
                    if (!fcmToken.isNullOrBlank()) sendUnregister(app, PendingUnregister(phone, fcmToken, authToken))
                }
        }
    }

    fun flushPendingUnregisters(context: Context) {
        val app = context.applicationContext
        val q = queue(app)
        val pending = q.list()
        if (pending.isEmpty()) return
        CoroutineScope(Dispatchers.IO).launch {
            for (entry in pending) {
                val outcome = sendUnregisterOnce(entry)
                when (outcome) {
                    UnregisterOutcome.DONE, UnregisterOutcome.FORBIDDEN -> q.remove(entry)
                    UnregisterOutcome.EXPIRED -> {
                        q.remove(entry)
                        runCatching { FirebaseMessaging.getInstance().deleteToken() }
                    }
                    UnregisterOutcome.RETRY -> Unit
                }
            }
        }
    }

    private fun sendUnregister(app: Context, entry: PendingUnregister) {
        CoroutineScope(Dispatchers.IO).launch {
            when (sendUnregisterOnce(entry)) {
                UnregisterOutcome.DONE, UnregisterOutcome.FORBIDDEN -> Unit
                UnregisterOutcome.EXPIRED -> runCatching { FirebaseMessaging.getInstance().deleteToken() }
                UnregisterOutcome.RETRY -> queue(app).enqueue(entry)
            }
        }
    }

    internal suspend fun sendUnregisterOnce(
        entry: PendingUnregister,
        call: suspend (SmartGuardApiService, UnregisterDevicePayload) -> Unit = { api, body -> api.unregisterDevice(body) }
    ): UnregisterOutcome = runSuspendCatching {
        call(apiWithToken(entry.authToken), UnregisterDevicePayload(entry.userPhone, entry.fcmToken))
    }.fold(
        onSuccess = { UnregisterOutcome.DONE },
        onFailure = { error ->
            when ((error as? HttpException)?.code()) {
                401 -> UnregisterOutcome.EXPIRED
                403 -> UnregisterOutcome.FORBIDDEN
                else -> UnregisterOutcome.RETRY
            }
        }
    )

    internal enum class UnregisterOutcome { DONE, EXPIRED, FORBIDDEN, RETRY }
}
