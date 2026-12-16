package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import vn.edu.hcmus.smartguard.domain.PhoneValidator

object UserPrefs {
    private const val FILE = "smartguard_prefs"
    private const val KEY_PHONE = "user_phone"
    private const val KEY_PENDING_TOKEN = "pending_fcm_token"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun getUserPhone(context: Context): String? =
        prefs(context).getString(KEY_PHONE, null)?.takeIf { it.isNotBlank() }

    fun setUserPhone(context: Context, phone: String) {
        prefs(context).edit().putString(KEY_PHONE, PhoneValidator.normalize(phone)).apply()
    }

    fun getPendingToken(context: Context): String? =
        prefs(context).getString(KEY_PENDING_TOKEN, null)?.takeIf { it.isNotBlank() }

    fun setPendingToken(context: Context, token: String?) {
        prefs(context).edit().apply {
            if (token.isNullOrBlank()) remove(KEY_PENDING_TOKEN) else putString(KEY_PENDING_TOKEN, token)
        }.apply()
    }
}
