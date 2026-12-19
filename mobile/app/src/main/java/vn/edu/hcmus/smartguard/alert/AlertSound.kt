package vn.edu.hcmus.smartguard.alert

import android.content.Context
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper

object AlertSound {
    private const val TONE_MS = 600
    private const val RELEASE_DELAY_MS = TONE_MS + 200L

    private val mainHandler = Handler(Looper.getMainLooper())

    fun play(@Suppress("UNUSED_PARAMETER") context: Context) {

        val tone = runCatching { ToneGenerator(AudioManager.STREAM_ALARM, 90) }.getOrNull() ?: return
        val started = runCatching { tone.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, TONE_MS) }
            .getOrDefault(false)
        if (!started) {
            runCatching { tone.release() }
            return
        }
        mainHandler.postDelayed({ runCatching { tone.release() } }, RELEASE_DELAY_MS)
    }
}
