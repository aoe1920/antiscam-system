package vn.edu.hcmus.smartguard.service.call

import android.Manifest
import android.os.Build

interface PhoneLine {
    val free: Boolean
    val talking: Boolean
    fun end(): Boolean
}

class HangUp private constructor(private val turn: CallTurn, private val line: PhoneLine) {
    fun available(): Boolean = turn.stillOn(lineBusy = !line.free)

    fun press(): Boolean {
        val ended = available() && line.end()
        return ended || line.free
    }

    companion object {
        val PERMISSIONS = listOf(Manifest.permission.ANSWER_PHONE_CALLS, Manifest.permission.READ_CONTACTS)

        fun offer(turn: CallTurn, line: PhoneLine, allowed: Boolean, sdk: Int = Build.VERSION.SDK_INT): HangUp? =
            HangUp(turn, line).takeIf { sdk >= Build.VERSION_CODES.P && allowed && !line.talking && it.available() }
    }
}
