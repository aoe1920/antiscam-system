package vn.edu.hcmus.smartguard.alert

interface AlarmOutput {
    val talking: Boolean
    fun ring()
    fun vibrate(patternMs: LongArray)
    fun silence()
}

class AlertAlarm(
    private val output: AlarmOutput,
    private val now: () -> Long,
    private val later: (Long, () -> Unit) -> Unit,
    private val onStopped: () -> Unit = {}
) {
    private var round = 0
    private var active = false

    fun start(repeat: Boolean) {
        stop(notify = false)
        active = true
        val mine = round
        val quiet = output.talking
        val keepGoing = repeat && !quiet
        runCatching { output.vibrate(if (keepGoing) LONG_BUZZ else SHORT_BUZZ) }
        if (keepGoing) {
            beat(mine, endsAt = now() + MAX_MS, count = 0)
        } else {
            if (!quiet) output.ring()
            later(ONE_PASS_MS) { if (mine == round) stop() }
        }
    }

    fun stop() = stop(notify = true)

    private fun stop(notify: Boolean) {
        val wasActive = active
        active = false
        round += 1
        output.silence()
        if (notify && wasActive) onStopped()
    }

    private fun beat(mine: Int, endsAt: Long, count: Int) {
        if (mine != round) return
        if (now() >= endsAt || output.talking) {
            stop()
            return
        }
        if (count % BEATS_PER_RING == 0) output.ring()
        later(BEAT_MS) { beat(mine, endsAt, count + 1) }
    }

    companion object {
        const val MAX_MS = 30_000L
        const val ONE_PASS_MS = 1_200L
        val SHORT_BUZZ = longArrayOf(0, 400, 200, 400)
        val LONG_BUZZ = longArrayOf(0) + LongArray(60) { if (it % 4 == 3) 1_000 else if (it % 2 == 0) 400 else 200 }
        private const val BEAT_MS = 500L
        private const val BEATS_PER_RING = 3
    }
}
