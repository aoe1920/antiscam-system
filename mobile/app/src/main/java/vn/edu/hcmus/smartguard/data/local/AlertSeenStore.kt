package vn.edu.hcmus.smartguard.data.local

import android.content.Context

interface AlertSeen {
    fun read(phone: String): Long
    fun write(phone: String, at: Long)
}

class AlertSeenStore(context: Context) : AlertSeen {
    private val prefs = context.applicationContext.getSharedPreferences("smartguard_alert_seen", Context.MODE_PRIVATE)

    override fun read(phone: String): Long = prefs.getLong(phone, 0L)

    override fun write(phone: String, at: Long) = prefs.edit().putLong(phone, at).apply()
}
