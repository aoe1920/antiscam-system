package vn.edu.hcmus.smartguard.service.call

class CallTurn private constructor(private val lineWasFree: Boolean) {
    private var wasBusy = false
    private var quietReads = 0

    fun stillOn(lineBusy: Boolean): Boolean {
        if (lineBusy) {
            wasBusy = true
            quietReads = 0
        } else if (wasBusy) {
            quietReads += 1
        }
        return lineWasFree && latest === this && quietReads < QUIET_READS
    }

    companion object {
        const val QUIET_READS = 3

        @Volatile
        private var latest: CallTurn? = null

        fun begin(lineFree: Boolean): CallTurn = CallTurn(lineFree).also { latest = it }
    }
}
