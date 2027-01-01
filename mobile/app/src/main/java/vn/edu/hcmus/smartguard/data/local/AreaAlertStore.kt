package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import vn.edu.hcmus.smartguard.domain.AreaAlertFilter

object AreaAlertStore {
    private const val FILE = "smartguard_area_alerts"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_SEEN_IDS = "seen_ids"
    private const val MAX_SEEN = 100

    private val _enabled = MutableStateFlow(true)
    val enabled: StateFlow<Boolean> = _enabled.asStateFlow()

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun load(context: Context): Boolean {
        val value = prefs(context).getBoolean(KEY_ENABLED, true)
        _enabled.value = value
        syncTopic(value)
        return value
    }

    fun isEnabled(context: Context): Boolean {
        val value = prefs(context).getBoolean(KEY_ENABLED, true)
        _enabled.value = value
        return value
    }

    fun setEnabled(context: Context, on: Boolean) {
        prefs(context).edit().putBoolean(KEY_ENABLED, on).apply()
        _enabled.value = on
        syncTopic(on)
    }

    fun hasSeen(context: Context, alertId: String): Boolean =
        alertId in readSeen(context)

    fun markSeen(context: Context, alertId: String) {
        val next = (readSeen(context) - alertId + alertId).takeLast(MAX_SEEN)
        prefs(context).edit().putString(KEY_SEEN_IDS, next.joinToString(",")).apply()
    }

    private fun readSeen(context: Context): List<String> =
        prefs(context).getString(KEY_SEEN_IDS, null)?.split(',')?.filter { it.isNotEmpty() }.orEmpty()

    private fun syncTopic(on: Boolean) {
        runCatching {
            val messaging = FirebaseMessaging.getInstance()
            if (on) messaging.subscribeToTopic(AreaAlertFilter.TOPIC_AREA_ALERTS)
            else messaging.unsubscribeFromTopic(AreaAlertFilter.TOPIC_AREA_ALERTS)
        }
    }
}
