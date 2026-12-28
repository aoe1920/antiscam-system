package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.StateFlow
import vn.edu.hcmus.smartguard.domain.ThemeKeeper
import vn.edu.hcmus.smartguard.domain.ThemeStorage

object ThemeStore {
    private const val FILE = "smartguard_theme"
    private const val KEY_THEME = "theme"

    @Volatile
    private var prefs: SharedPreferences? = null

    private val keeper = ThemeKeeper(object : ThemeStorage {
        override fun read(): String? = prefs?.getString(KEY_THEME, null)

        override fun write(value: String) {
            prefs?.edit()?.putString(KEY_THEME, value)?.apply()
        }
    })

    val dark: StateFlow<Boolean> = keeper.dark

    fun install(context: Context) {
        prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        keeper.load()
    }

    fun choose(dark: Boolean) = keeper.choose(dark)
}
