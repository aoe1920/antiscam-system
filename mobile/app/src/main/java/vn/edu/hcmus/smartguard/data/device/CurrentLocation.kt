package vn.edu.hcmus.smartguard.data.device

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.LocateError
import vn.edu.hcmus.smartguard.util.runSuspendCatching

sealed interface LocateOutcome {
    data class Found(val coords: LatLng) : LocateOutcome
    data class Failed(val error: LocateError) : LocateOutcome
}

interface LocationSource {
    fun hasPermission(): Boolean
    suspend fun current(): LocateOutcome
}

object CurrentLocation {
    val PERMISSIONS = arrayOf(
        Manifest.permission.ACCESS_FINE_LOCATION,
        Manifest.permission.ACCESS_COARSE_LOCATION
    )

    fun source(context: Context?): LocationSource {
        val appContext = context?.applicationContext ?: return UnsupportedLocationSource
        return DeviceLocationSource(appContext)
    }
}

private object UnsupportedLocationSource : LocationSource {
    override fun hasPermission(): Boolean = false
    override suspend fun current(): LocateOutcome = LocateOutcome.Failed(LocateError.UNSUPPORTED)
}

private class DeviceLocationSource(private val appContext: Context) : LocationSource {
    private fun hasFine(): Boolean =
        ContextCompat.checkSelfPermission(appContext, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED

    private fun hasCoarse(): Boolean =
        ContextCompat.checkSelfPermission(appContext, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED

    override fun hasPermission(): Boolean = hasFine() || hasCoarse()

    override suspend fun current(): LocateOutcome {
        if (!hasPermission()) return LocateOutcome.Failed(LocateError.DENIED)
        val manager = appContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            ?: return LocateOutcome.Failed(LocateError.UNSUPPORTED)

        val recent = recentLastKnown(manager)
        if (recent != null) return LocateOutcome.Found(recent)

        if (!LocationManagerCompat.isLocationEnabled(manager)) {
            return LocateOutcome.Failed(LocateError.UNAVAILABLE)
        }

        val providers = activeProviders(manager)
        if (providers.isEmpty()) return LocateOutcome.Failed(LocateError.UNAVAILABLE)

        return runSuspendCatching {
            withTimeoutOrNull(AreaAlert.LOCATION_TIMEOUT_MS) {
                requestOnce(manager, providers)
            }
        }.fold(
            onSuccess = { coords ->
                if (coords != null) LocateOutcome.Found(coords) else LocateOutcome.Failed(LocateError.UNAVAILABLE)
            },
            onFailure = { error ->
                if (error is SecurityException) {
                    LocateOutcome.Failed(LocateError.DENIED)
                } else {
                    LocateOutcome.Failed(LocateError.UNAVAILABLE)
                }
            }
        )
    }

    @SuppressLint("MissingPermission")
    private fun recentLastKnown(manager: LocationManager): LatLng? {
        val now = System.currentTimeMillis()
        return try {
            manager.getProviders(true)
                .mapNotNull { provider ->
                    runCatching { manager.getLastKnownLocation(provider) }.getOrNull()
                }
                .filter { AreaAlert.isFreshLocation(it.time, now) && it.toValidLatLng() != null }
                .maxByOrNull { it.time }
                ?.toValidLatLng()
        } catch (_: SecurityException) {
            null
        }
    }

    private fun activeProviders(manager: LocationManager): List<String> {
        val result = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            runCatching { manager.isProviderEnabled(LocationManager.FUSED_PROVIDER) }.getOrDefault(false)
        ) {
            result += LocationManager.FUSED_PROVIDER
        }
        if (runCatching { manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) }.getOrDefault(false)) {
            result += LocationManager.NETWORK_PROVIDER
        }
        if (hasFine() && runCatching { manager.isProviderEnabled(LocationManager.GPS_PROVIDER) }.getOrDefault(false)) {
            result += LocationManager.GPS_PROVIDER
        }
        return result
    }

    @SuppressLint("MissingPermission")
    private suspend fun requestOnce(manager: LocationManager, providers: List<String>): LatLng? =
        suspendCancellableCoroutine { continuation ->
            val settled = AtomicBoolean(false)
            val remaining = AtomicInteger(providers.size)
            val signals = providers.map { CancellationSignal() }
            val executor = ContextCompat.getMainExecutor(appContext)

            continuation.invokeOnCancellation {
                settled.set(true)
                signals.forEach { runCatching { it.cancel() } }
            }

            providers.forEachIndexed { index, provider ->
                try {
                    LocationManagerCompat.getCurrentLocation(
                        manager,
                        provider,
                        signals[index],
                        executor
                    ) { location ->
                        val coords = location?.toValidLatLng()
                        if (coords != null && settled.compareAndSet(false, true)) {
                            signals.forEach { runCatching { it.cancel() } }
                            if (continuation.isActive) continuation.resume(coords)
                        } else if (remaining.decrementAndGet() == 0 && settled.compareAndSet(false, true)) {
                            if (continuation.isActive) continuation.resume(null)
                        }
                    }
                } catch (_: Exception) {
                    if (remaining.decrementAndGet() == 0 && settled.compareAndSet(false, true)) {
                        if (continuation.isActive) continuation.resume(null)
                    }
                }
            }
        }

    private fun Location.toValidLatLng(): LatLng? = AreaAlert.validCoords(latitude, longitude)
}
