package vn.edu.hcmus.smartguard.data.device

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.telecom.TelecomManager
import vn.edu.hcmus.smartguard.service.call.PhoneLine

class CallLine(private val context: Context) : PhoneLine {
    override val free: Boolean
        get() = mode() == AudioManager.MODE_NORMAL

    override val talking: Boolean
        get() = mode().let { it == AudioManager.MODE_IN_CALL || it == AudioManager.MODE_IN_COMMUNICATION }

    @SuppressLint("MissingPermission")
    override fun end(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
        @Suppress("DEPRECATION")
        return runCatching { context.getSystemService(TelecomManager::class.java)?.endCall() }.getOrNull() == true
    }

    private fun mode(): Int = context.getSystemService(AudioManager::class.java)?.mode ?: AudioManager.MODE_NORMAL
}
