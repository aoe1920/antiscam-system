package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.StateFlow
import vn.edu.hcmus.smartguard.domain.ProtectionKeeper
import vn.edu.hcmus.smartguard.domain.ProtectionMode
import vn.edu.hcmus.smartguard.domain.ProtectionStorage

object ProtectionStore {
    private const val FILE = "smartguard_protection"
    private const val KEY_MODE = "mode"

    @Volatile
    private var prefs: SharedPreferences? = null

    private val keeper = ProtectionKeeper(object : ProtectionStorage {
        override fun read(): String? = prefs?.getString(KEY_MODE, null)

        override fun write(value: String) {
            prefs?.edit()?.putString(KEY_MODE, value)?.apply()
        }
    })

    val mode: StateFlow<ProtectionMode> = keeper.mode

    fun install(context: Context) {
        prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        keeper.load()
    }

    fun choose(next: ProtectionMode) = keeper.choose(next)
}
