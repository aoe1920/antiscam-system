package vn.edu.hcmus.smartguard.data.device

import android.content.Context
import android.media.AudioManager

object CallLine {
    fun talking(context: Context): Boolean = when (mode(context)) {
        AudioManager.MODE_IN_CALL, AudioManager.MODE_IN_COMMUNICATION -> true
        else -> false
    }

    private fun mode(context: Context): Int = context.getSystemService(AudioManager::class.java)?.mode ?: AudioManager.MODE_NORMAL
}
