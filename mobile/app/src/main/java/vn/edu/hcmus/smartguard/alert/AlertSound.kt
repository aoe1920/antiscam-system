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

    /**
     * Chỉ được gọi cho cảnh báo đỏ (CRITICAL / SOS), nên kêu cả khi máy để Rung hoặc Im lặng
     * (PA02 U003, chốt hướng A ngày 16/12). Dùng luồng STREAM_ALARM như đồng hồ báo thức:
     * âm lượng theo mức "Báo thức" của máy, không theo nút gạt chuông.
     */
    fun play(@Suppress("UNUSED_PARAMETER") context: Context) {
        // ToneGenerator giữ tài nguyên native: phải release() sau khi phát, nếu không sẽ rò rỉ
        // và đến lúc hết slot AudioTrack thì constructor ném RuntimeException.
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
