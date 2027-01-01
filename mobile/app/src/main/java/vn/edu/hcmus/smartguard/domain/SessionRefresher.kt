package vn.edu.hcmus.smartguard.domain

import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import retrofit2.HttpException
import vn.edu.hcmus.smartguard.data.remote.AuthApi
import vn.edu.hcmus.smartguard.util.runSuspendCatching

class SessionRefresher(
    private val keeper: SessionKeeper,
    private val api: AuthApi,
    private val now: () -> Long = System::currentTimeMillis,
    private val networkRetryDelayMs: Long = NETWORK_RETRY_DELAY_MS
) {
    private val inFlight = AtomicBoolean(false)

    @Volatile
    private var nextNetworkRetryAt = 0L

    suspend fun refreshIfDue(): RefreshOutcome {
        val current = keeper.session.value ?: return RefreshOutcome.SKIPPED
        val time = now()
        if (!keeper.needsRefresh()) return RefreshOutcome.SKIPPED
        if (time < nextNetworkRetryAt) return RefreshOutcome.SKIPPED
        if (!inFlight.compareAndSet(false, true)) return RefreshOutcome.SKIPPED
        return try {
            val result = runSuspendCatching { api.refresh() }
            val envelope = result.getOrElse { error ->
                if (error is HttpException) {
                    when (error.code()) {
                        401 -> {
                            keeper.onTokenRejected(current.token)
                            return RefreshOutcome.EXPIRED
                        }
                        403 -> {
                            keeper.blockRefresh(time + Session.REFRESH_INTERVAL_MS)
                            return RefreshOutcome.BLOCKED
                        }
                    }
                }
                nextNetworkRetryAt = time + networkRetryDelayMs
                return RefreshOutcome.TRANSIENT_FAILURE
            }
            val renewed = Session.fromLogin(envelope.data, time)
            if (renewed == null) {
                nextNetworkRetryAt = time + networkRetryDelayMs
                RefreshOutcome.TRANSIENT_FAILURE
            } else {
                nextNetworkRetryAt = 0L
                keeper.save(renewed)
                RefreshOutcome.REFRESHED
            }
        } finally {
            inFlight.set(false)
        }
    }

    fun triggerAsync(scope: CoroutineScope = CoroutineScope(Dispatchers.IO)) {
        scope.launch { refreshIfDue() }
    }

    enum class RefreshOutcome {
        SKIPPED,
        REFRESHED,
        EXPIRED,
        BLOCKED,
        TRANSIENT_FAILURE
    }

    companion object {
        const val NETWORK_RETRY_DELAY_MS = 5 * 60 * 1000L
    }
}
