package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import retrofit2.HttpException
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.HistoryEntry
import vn.edu.hcmus.smartguard.util.runSuspendCatching

sealed interface HistoryState {
    data object NeedSignIn : HistoryState
    data object Loading : HistoryState
    data object Failed : HistoryState
    data class Ready(val entries: List<HistoryEntry>) : HistoryState
}

@Stable
class HistoryFeed(
    private val scope: CoroutineScope,
    private val now: () -> Long = System::currentTimeMillis,
    private val fetch: suspend (String) -> List<Map<String, Any?>>
) {
    var state by mutableStateOf<HistoryState>(HistoryState.Loading)
        private set
    var today by mutableStateOf<DayStats?>(null)
        private set

    private var owner: String? = null
    private var job: Job? = null

    fun poll(phone: String?) {
        if (phone != owner || job?.isActive != true) reload(phone)
    }

    fun retry(phone: String?) {
        state = HistoryState.Loading
        reload(phone)
    }

    fun reload(phone: String?) {
        job?.cancel()
        if (phone != owner || phone == null) {
            owner = phone
            today = null
            state = if (phone == null) HistoryState.NeedSignIn else HistoryState.Loading
        }
        if (phone == null) return
        job = scope.launch {
            val result = runSuspendCatching { fetch(phone) }
            if (phone != owner) return@launch
            result
                .onSuccess { records ->
                    state = HistoryState.Ready(records.map { HistoryEntry.from(it) })
                    today = DayStats.fromHistory(records, now())
                }
                .onFailure {
                    if (it is HttpException && it.code() == 401) {
                        state = HistoryState.NeedSignIn
                        today = null
                    } else if (state !is HistoryState.Ready) {
                        state = HistoryState.Failed
                    }
                }
        }
    }
}
