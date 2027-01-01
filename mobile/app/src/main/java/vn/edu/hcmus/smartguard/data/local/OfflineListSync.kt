package vn.edu.hcmus.smartguard.data.local

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.remote.OfflineListApi
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.util.runSuspendCatching

object OfflineListSync {
    const val REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000L

    @Volatile
    private var lastAttemptAt = 0L

    suspend fun syncNow(
        api: OfflineListApi = SmartGuardNetwork.openService(OfflineListApi::class.java),
        nowMs: Long = System.currentTimeMillis(),
        force: Boolean = false
    ): SyncResult {
        if (!force && LocalOfflineBlacklist.currentUpdatedAtMs() > 0L &&
            nowMs - LocalOfflineBlacklist.currentUpdatedAtMs() < REFRESH_INTERVAL_MS
        ) {
            return SyncResult.SKIPPED
        }
        val response = runSuspendCatching { api.getOfflineList(LocalOfflineBlacklist.currentEtag()) }.getOrNull()
            ?: return SyncResult.FAILED
        return when (response.code()) {
            304 -> {
                LocalOfflineBlacklist.markUnchanged(response.headers()["ETag"], nowMs)
                SyncResult.NOT_MODIFIED
            }
            200 -> {
                val dto = response.body()?.data
                if (dto != null && LocalOfflineBlacklist.replaceFromServer(dto, response.headers()["ETag"], nowMs)) {
                    SyncResult.UPDATED
                } else {
                    SyncResult.FAILED
                }
            }
            else -> SyncResult.FAILED
        }
    }

    fun syncIfDue(scope: CoroutineScope = CoroutineScope(Dispatchers.IO)) {
        val now = System.currentTimeMillis()
        if (now - lastAttemptAt < 60_000L) return
        lastAttemptAt = now
        scope.launch { syncNow(nowMs = now) }
    }

    enum class SyncResult { SKIPPED, UPDATED, NOT_MODIFIED, FAILED }
}
