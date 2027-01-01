package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import java.util.UUID

object DeviceIdStore {
    private const val FILE = "smartguard_device"
    private const val KEY_ID = "install_id"

    fun getOrCreate(context: Context): String {
        val prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        val existing = prefs.getString(KEY_ID, null)?.takeIf { it.length in 8..64 }
        if (existing != null) return existing
        val created = UUID.randomUUID().toString()
        prefs.edit().putString(KEY_ID, created).apply()
        return created
    }
}
