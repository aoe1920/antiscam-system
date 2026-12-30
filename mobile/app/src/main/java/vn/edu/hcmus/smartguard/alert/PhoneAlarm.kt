package vn.edu.hcmus.smartguard.alert

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import vn.edu.hcmus.smartguard.data.device.CallLine

class PhoneAlarm(private val context: Context) : AlarmOutput {
    private var tone: ToneGenerator? = null

    override val talking: Boolean
        get() = CallLine.talking(context)

    override fun ring() {
        val player = tone ?: runCatching { ToneGenerator(AudioManager.STREAM_ALARM, VOLUME) }.getOrNull() ?: return
        tone = player
        runCatching { player.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, TONE_MS) }
    }

    override fun vibrate(repeat: Boolean) {
        val vibrator = vibrator()?.takeIf { it.hasVibrator() } ?: return
        val effect = VibrationEffect.createWaveform(PATTERN_MS, if (repeat) 0 else -1)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        }
    }

    override fun silence() {
        tone?.let { runCatching { it.release() } }
        tone = null
        runCatching { vibrator()?.cancel() }
    }

    private fun vibrator(): Vibrator? = context.getSystemService(Vibrator::class.java)

    private companion object {
        const val VOLUME = 90
        const val TONE_MS = 600
        val PATTERN_MS = longArrayOf(0, 400, 200, 400, 500)
    }
}
