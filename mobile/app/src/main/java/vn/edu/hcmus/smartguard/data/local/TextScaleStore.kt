package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

object TextScaleStore {
    private const val FILE = "smartguard_display"
    private const val KEY_LARGE_TEXT = "large_text"

    private val _largeText = MutableStateFlow(false)
    val largeText: StateFlow<Boolean> = _largeText.asStateFlow()

    @Volatile
    private var prefs: android.content.SharedPreferences? = null

    fun install(context: Context) {
        prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        _largeText.value = prefs?.getBoolean(KEY_LARGE_TEXT, false) == true
    }

    fun choose(large: Boolean) {
        _largeText.value = large
        prefs?.edit()?.putBoolean(KEY_LARGE_TEXT, large)?.apply()
    }

    fun toggle() = choose(!_largeText.value)
}
