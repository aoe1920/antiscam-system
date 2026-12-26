package vn.edu.hcmus.smartguard.ui.area

import android.content.Context
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.device.CurrentLocation
import vn.edu.hcmus.smartguard.data.device.LocateOutcome
import vn.edu.hcmus.smartguard.data.device.LocationSource
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.AreaApi
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.LocateError
import vn.edu.hcmus.smartguard.util.runSuspendCatching

sealed interface AreaLoad {
    data object Loading : AreaLoad
    data class Failed(val message: String) : AreaLoad
    data class Ready(val alerts: List<AreaAlert>) : AreaLoad
}

@Stable
class AreaController(
    context: Context?,
    private val scope: CoroutineScope,
    private val api: AreaApi = SmartGuardNetwork.openService(AreaApi::class.java),
    private val locator: LocationSource = CurrentLocation.source(context)
) {
    var center by mutableStateOf(AreaAlert.DEFAULT_CENTER)
        private set
    var usingCurrentLocation by mutableStateOf(false)
        private set
    var load by mutableStateOf<AreaLoad>(AreaLoad.Loading)
        private set
    var locating by mutableStateOf(false)
        private set
    var locateError by mutableStateOf<String?>(null)
        private set

    val alertCount: Int
        get() = (load as? AreaLoad.Ready)?.alerts?.size ?: 0

    private var requestSeq = 0L
    private var fetchJob: Job? = null
    private var inFlightQuery: LatLng? = null
    private var hasFetched = false

    fun hasLocationPermission(): Boolean = locator.hasPermission()

    fun refresh() {
        val query = center.roundedForQuery()
        if (fetchJob?.isActive == true && inFlightQuery == query) return
        fetch(query)
    }

    fun useCenter(coords: LatLng, currentLocation: Boolean = true) {
        if (!coords.isValid()) return
        center = coords
        usingCurrentLocation = currentLocation
        locateError = null
        fetch(coords.roundedForQuery())
    }

    fun onSheetOpened() {
        if (locator.hasPermission() && !usingCurrentLocation) {
            autoLocateOnOpen()
        } else if (!hasFetched || load is AreaLoad.Failed) {
            refresh()
        }
    }

    fun locateMe() {
        if (locating) return
        locating = true
        locateError = null
        scope.launch {
            try {
                val outcome = runSuspendCatching { locator.current() }
                    .getOrElse { LocateOutcome.Failed(LocateError.UNAVAILABLE) }
                when (outcome) {
                    is LocateOutcome.Found -> {
                        if (outcome.coords.isValid()) {
                            useCenter(outcome.coords, currentLocation = true)
                        } else {
                            locateError = LocateError.UNAVAILABLE.message
                        }
                    }
                    is LocateOutcome.Failed -> {
                        locateError = outcome.error.message
                    }
                }
            } finally {
                locating = false
            }
        }
    }

    fun onLocationPermissionDenied() {
        locateError = LocateError.DENIED.message
    }

    private fun autoLocateOnOpen() {
        if (locating) return
        locating = true
        locateError = null
        scope.launch {
            try {
                val outcome = runSuspendCatching { locator.current() }
                    .getOrElse { LocateOutcome.Failed(LocateError.UNAVAILABLE) }
                if (outcome is LocateOutcome.Found && outcome.coords.isValid()) {
                    useCenter(outcome.coords, currentLocation = true)
                } else if (!hasFetched || load is AreaLoad.Failed) {
                    refresh()
                }
            } finally {
                locating = false
            }
        }
    }

    private fun fetch(query: LatLng) {
        fetchJob?.cancel()
        val seq = ++requestSeq
        inFlightQuery = query
        hasFetched = true
        load = AreaLoad.Loading
        fetchJob = scope.launch {
            val result = runSuspendCatching {
                val envelope = api.nearbyAlerts(query.lat, query.lng, AreaAlert.AREA_RADIUS_KM)
                if (!envelope.success && envelope.data == null) {
                    throw IllegalStateException(FALLBACK_ERROR)
                }
                AreaAlert.fromDtos(envelope.data)
            }
            if (seq != requestSeq) return@launch
            inFlightQuery = null
            load = result.fold(
                onSuccess = { AreaLoad.Ready(it) },
                onFailure = { AreaLoad.Failed(ApiError.message(it, FALLBACK_ERROR)) }
            )
        }
    }

    companion object {
        const val FALLBACK_ERROR = "Chưa tải được cảnh báo khu vực."
    }
}
