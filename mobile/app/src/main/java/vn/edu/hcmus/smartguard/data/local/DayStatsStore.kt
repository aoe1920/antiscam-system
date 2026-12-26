package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.Flow
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.DayStatsLedger
import vn.edu.hcmus.smartguard.domain.DayStatsStorage
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.RiskTone

object DayStatsStore {
    private const val FILE = "smartguard_day_stats"
    private const val KEY_DAY = "day"
    private const val PREFIX_COUNT = "count_"

    private val ledger = DayStatsLedger()

    fun record(context: Context, tone: RiskTone, now: Long = System.currentTimeMillis()) {
        ledger.record(storageFor(context), tone, now)
    }

    fun record(context: Context, risk: RiskDisplay) {
        if (risk != RiskDisplay.UNVERIFIED) record(context, risk.tone)
    }

    fun today(context: Context, now: Long = System.currentTimeMillis()): DayStats =
        ledger.today(storageFor(context), now)

    fun flow(context: Context): Flow<DayStats> {
        val appContext = context.applicationContext ?: context
        return ledger.flow({ storageFor(appContext) })
    }

    private fun storageFor(context: Context): DayStatsStorage {
        val appContext = context.applicationContext ?: context
        return PrefsStorage(appContext.getSharedPreferences(FILE, Context.MODE_PRIVATE))
    }

    private class PrefsStorage(private val prefs: SharedPreferences) : DayStatsStorage {
        override fun readDay(): String? = prefs.getString(KEY_DAY, null)

        override fun readCount(tone: RiskTone): Int = runCatching {
            prefs.getInt(keyFor(tone), 0)
        }.getOrDefault(0).coerceAtLeast(0)

        override fun write(dayKey: String, counts: Map<RiskTone, Int>) {
            val editor = prefs.edit().putString(KEY_DAY, dayKey)
            for (tone in RiskTone.entries) {
                editor.putInt(keyFor(tone), (counts[tone] ?: 0).coerceAtLeast(0))
            }
            editor.apply()
        }

        private fun keyFor(tone: RiskTone): String = PREFIX_COUNT + tone.name
    }
}
