package vn.edu.hcmus.smartguard.util

import kotlin.coroutines.cancellation.CancellationException

/** Như runCatching nhưng không nuốt CancellationException, để coroutine bị hủy dừng đúng cách. */
inline fun <T> runSuspendCatching(block: () -> T): Result<T> =
    try {
        Result.success(block())
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Result.failure(e)
    }
