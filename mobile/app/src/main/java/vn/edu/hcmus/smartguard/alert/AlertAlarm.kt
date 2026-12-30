package vn.edu.hcmus.smartguard.alert

interface AlarmOutput {
    val talking: Boolean
    fun ring()
    fun vibrate(repeat: Boolean)
    fun silence()
}

class AlertAlarm(
    private val output: AlarmOutput,
    private val now: () -> Long,
    private val later: (Long, () -> Unit) -> Unit
) {
    private var round = 0

    fun start(repeat: Boolean) {
        stop()
        val mine = round
        val quiet = output.talking
        val keepGoing = repeat && !quiet
        runCatching { output.vibrate(keepGoing) }
        if (keepGoing) {
            beat(mine, endsAt = now() + MAX_MS, count = 0)
        } else {
            if (!quiet) output.ring()
            later(ONE_PASS_MS) { if (mine == round) stop() }
        }
    }

    fun stop() {
        round += 1
        output.silence()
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
        private const val BEAT_MS = 500L
        private const val BEATS_PER_RING = 3
    }
}
