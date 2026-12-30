package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import vn.edu.hcmus.smartguard.domain.ReportedStorage

class ReportedMessageStore(context: Context) : ReportedStorage {
    private val prefs = context.applicationContext.getSharedPreferences("smartguard_reported_messages", Context.MODE_PRIVATE)

    override fun read(): List<String> = prefs.getString(KEY, null)?.split(',')?.filter { it.isNotEmpty() }.orEmpty()

    override fun write(keys: List<String>) = prefs.edit().putString(KEY, keys.joinToString(",")).apply()

    private companion object {
        const val KEY = "keys"
    }
}
