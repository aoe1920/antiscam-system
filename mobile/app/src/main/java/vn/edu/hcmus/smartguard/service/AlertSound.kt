package vn.edu.hcmus.smartguard.service

import android.content.Context
import android.media.AudioManager
import android.media.ToneGenerator

object AlertSound {
    fun play(context: Context) {
        runCatching {
            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            if (audioManager?.ringerMode == AudioManager.RINGER_MODE_NORMAL) {
                ToneGenerator(AudioManager.STREAM_ALARM, 90).startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 600)
            }
        }
    }
}
