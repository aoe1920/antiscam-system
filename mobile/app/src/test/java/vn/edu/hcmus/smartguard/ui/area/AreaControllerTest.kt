package vn.edu.hcmus.smartguard.ui.area

import java.io.IOException
import java.net.SocketTimeoutException
import java.util.Collections
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.withContext
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.device.LocateOutcome
import vn.edu.hcmus.smartguard.data.device.LocationSource
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.AreaAlertDto
import vn.edu.hcmus.smartguard.data.remote.AreaApi
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.LocateError

class AreaControllerTest {
    private data class QueryCall(val lat: Double?, val lng: Double?, val radiusKm: Int)

    private class FakeAreaApi(
        private val handler: suspend (QueryCall) -> ApiEnvelope<List<AreaAlertDto?>>
    ) : AreaApi {
        val calls = mutableListOf<QueryCall>()

        override suspend fun nearbyAlerts(
            lat: Double?,
            lng: Double?,
            radiusKm: Int
        ): ApiEnvelope<List<AreaAlertDto?>> {
            val call = QueryCall(lat, lng, radiusKm)
            calls += call
            return handler(call)
        }
    }

    private class FakeLocationSource(
        private val granted: Boolean,
        private val onCurrent: suspend () -> LocateOutcome
    ) : LocationSource {
        var calls = 0
        override fun hasPermission(): Boolean = granted
        override suspend fun current(): LocateOutcome {
            calls += 1
            return onCurrent()
        }
    }

    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Unconfined + CoroutineExceptionHandler { _, error -> uncaught += error }
    )

    @After
    fun tearDown() {
        scope.cancel()
        assertEquals(emptyList<Throwable>(), uncaught.toList())
    }

    private fun shownAlerts(controller: AreaController): Int = (controller.load as? AreaLoad.Ready)?.alerts?.size ?: 0

    private fun dto(
        id: String,
        title: String,
        lat: Double? = 10.763,
        lng: Double? = 106.683,
        distance: Double? = 420.0,
        level: String? = "CRITICAL"
    ) = AreaAlertDto(id = id, title = title, lat = lat, lng = lng, distance_meters = distance, risk_level = level)

    @Test
    fun startsLoadingWithZeroAlertCountAndDefaultCenter() {
        val api = FakeAreaApi { ApiEnvelope(true, emptyList(), null) }
        val controller = AreaController(null, scope, api)

        assertEquals(AreaLoad.Loading, controller.load)
        assertEquals(0, shownAlerts(controller))
        assertEquals(AreaAlert.DEFAULT_CENTER, controller.center)
        assertFalse(controller.usingCurrentLocation)
        assertEquals(0, api.calls.size)
    }

    @Test
    fun refreshSendsRoundedCoordinatesAndUpdatesAlerts() {
        val api = FakeAreaApi {
            ApiEnvelope(
                true,
                listOf(
                    dto("1", "Cảnh báo lừa đảo (DEPOSIT_SCAM): Cọc phòng trọ", 10.763, 106.683, 420.0, "CRITICAL"),
                    dto("2", "Mạo danh giao hàng", 95.0, 106.68, null, null),
                    null,
                    dto("", "Bỏ qua id trống")
                ),
                null
            )
        }
        val controller = AreaController(null, scope, api)

        controller.refresh()

        assertEquals(listOf(QueryCall(null, null, 3)), api.calls)
        assertEquals(AreaAlert.DEFAULT_CENTER, controller.center)
        assertEquals(2, shownAlerts(controller))
        val ready = controller.load as AreaLoad.Ready
        assertEquals("Lừa cọc: Cọc phòng trọ", ready.alerts[0].title)
        assertEquals(LatLng(10.763, 106.683), ready.alerts[0].coords)
        assertEquals("Mạo danh giao hàng", ready.alerts[1].title)
        assertNull(ready.alerts[1].coords)
        assertEquals("Chưa rõ", ready.alerts[1].levelLabel)
        assertEquals("", ready.alerts[1].distanceText)
    }

    @Test
    fun pressingRefreshTwiceWhileInFlightSendsOnlyOnce() {
        val answer = CompletableDeferred<ApiEnvelope<List<AreaAlertDto?>>>()
        val api = FakeAreaApi { answer.await() }
        val controller = AreaController(null, scope, api)

        controller.refresh()
        controller.refresh()
        controller.refresh()

        assertEquals(1, api.calls.size)
        assertEquals(AreaLoad.Loading, controller.load)

        answer.complete(ApiEnvelope(true, listOf(dto("1", "Cảnh báo")), null))
        assertEquals(1, shownAlerts(controller))

        controller.refresh()
        assertEquals(2, api.calls.size)
    }

    @Test
    fun queuedDoubleRefreshBeforeExecutionSendsOnlyOnce() {
        val queue = ArrayDeque<Runnable>()
        val queuedDispatcher = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) {
                queue += block
            }
        }
        val queuedScope = CoroutineScope(SupervisorJob() + queuedDispatcher)
        val api = FakeAreaApi { ApiEnvelope(true, listOf(dto("1", "Cảnh báo")), null) }
        val controller = AreaController(null, queuedScope, api)

        controller.refresh()
        controller.refresh()
        while (queue.isNotEmpty()) queue.removeFirst().run()

        assertEquals(1, api.calls.size)
        assertEquals(1, shownAlerts(controller))
        queuedScope.cancel()
    }

    @Test
    fun changingCenterWhileFirstRequestIsPendingPreventsStaleOverwrite() {
        val first = CompletableDeferred<ApiEnvelope<List<AreaAlertDto?>>>()
        val second = CompletableDeferred<ApiEnvelope<List<AreaAlertDto?>>>()
        var callIndex = 0
        val api = FakeAreaApi {
            when (++callIndex) {
                1 -> withContext(NonCancellable) { first.await() }
                else -> second.await()
            }
        }
        val controller = AreaController(null, scope, api)

        controller.refresh()
        val nextCenter = LatLng(10.812345, 106.712345)
        controller.useCenter(nextCenter, currentLocation = true)

        assertEquals(nextCenter, controller.center)
        assertTrue(controller.usingCurrentLocation)
        assertEquals(
            listOf(QueryCall(null, null, 3), QueryCall(null, null, 3)),
            api.calls
        )

        second.complete(ApiEnvelope(true, listOf(dto("new", "Cảnh báo mới", lat = 10.812, lng = 106.712)), null))
        assertEquals(listOf("new"), (controller.load as AreaLoad.Ready).alerts.map { it.id })

        first.complete(ApiEnvelope(true, listOf(dto("old", "Cảnh báo cũ", lat = 10.812, lng = 106.712)), null))
        assertEquals(listOf("new"), (controller.load as AreaLoad.Ready).alerts.map { it.id })
        assertEquals(1, shownAlerts(controller))
    }

    @Test
    fun staleFailureDoesNotOverwriteNewerSuccess() {
        val first = CompletableDeferred<ApiEnvelope<List<AreaAlertDto?>>>()
        val second = CompletableDeferred<ApiEnvelope<List<AreaAlertDto?>>>()
        var callIndex = 0
        val api = FakeAreaApi {
            when (++callIndex) {
                1 -> withContext(NonCancellable) { first.await() }
                else -> second.await()
            }
        }
        val controller = AreaController(null, scope, api)

        controller.refresh()
        controller.useCenter(LatLng(10.8, 106.7))
        second.complete(ApiEnvelope(true, listOf(dto("ok", "Mới", lat = 10.8, lng = 106.7)), null))
        first.completeExceptionally(IOException("offline"))

        assertEquals(listOf("ok"), (controller.load as AreaLoad.Ready).alerts.map { it.id })
    }

    @Test
    fun networkAndServerErrorsReportClearVietnameseMessages() {
        val cases = listOf(
            IOException("no net") to ApiError.NETWORK,
            SocketTimeoutException("timeout") to ApiError.TIMEOUT,
            HttpException(Response.error<Any>(503, "{}".toResponseBody())) to ApiError.SERVER,
            HttpException(Response.error<Any>(429, "{}".toResponseBody())) to ApiError.TOO_FAST,
            HttpException(
                Response.error<Any>(400, """{"detail":{"message":"Tọa độ không hợp lệ"}}""".toResponseBody())
            ) to "Tọa độ không hợp lệ"
        )
        for ((error, expected) in cases) {
            val api = FakeAreaApi { throw error }
            val controller = AreaController(null, scope, api)
            controller.refresh()
            val failed = controller.load as AreaLoad.Failed
            assertEquals(expected, failed.message)
            assertEquals(0, shownAlerts(controller))
        }

        val badEnvelope = FakeAreaApi { ApiEnvelope(false, null, null) }
        val controller = AreaController(null, scope, badEnvelope)
        controller.refresh()
        assertEquals(AreaController.FALLBACK_ERROR, (controller.load as AreaLoad.Failed).message)
    }

    @Test
    fun useCenterIgnoresOutOfRangeOrNonFiniteCoordinates() {
        val api = FakeAreaApi { ApiEnvelope(true, emptyList(), null) }
        val controller = AreaController(null, scope, api)

        controller.useCenter(LatLng(91.0, 106.68))
        controller.useCenter(LatLng(10.76, -181.0))
        controller.useCenter(LatLng(Double.NaN, 106.68))
        controller.useCenter(LatLng(10.76, Double.POSITIVE_INFINITY))

        assertEquals(AreaAlert.DEFAULT_CENTER, controller.center)
        assertFalse(controller.usingCurrentLocation)
        assertEquals(0, api.calls.size)
    }

    @Test
    fun locateMeKeepsExactCoordsOnMapAndRoundsQueryAndBlocksDoubleTap() {
        val fix = CompletableDeferred<LocateOutcome>()
        val locator = FakeLocationSource(granted = true) { fix.await() }
        val api = FakeAreaApi { ApiEnvelope(true, listOf(dto("a", "Cảnh báo")), null) }
        val controller = AreaController(null, scope, api, locator)

        controller.locateMe()
        controller.locateMe()
        assertTrue(controller.locating)
        assertEquals(1, locator.calls)

        val exact = LatLng(10.777777, 106.699999)
        fix.complete(LocateOutcome.Found(exact))

        assertFalse(controller.locating)
        assertNull(controller.locateError)
        assertTrue(controller.usingCurrentLocation)
        assertEquals(exact, controller.center)
        assertEquals(listOf(QueryCall(null, null, 3)), api.calls)
    }

    @Test
    fun locateFailureShowsMessageAndPreservesDefaultCenter() {
        val api = FakeAreaApi { ApiEnvelope(true, emptyList(), null) }
        val unsupported = AreaController(null, scope, api)
        unsupported.locateMe()
        assertEquals(LocateError.UNSUPPORTED.message, unsupported.locateError)
        assertEquals(AreaAlert.DEFAULT_CENTER, unsupported.center)
        assertFalse(unsupported.usingCurrentLocation)

        val unavailable = AreaController(
            null,
            scope,
            api,
            FakeLocationSource(granted = true) { LocateOutcome.Failed(LocateError.UNAVAILABLE) }
        )
        unavailable.locateMe()
        assertEquals(LocateError.UNAVAILABLE.message, unavailable.locateError)
        assertEquals(AreaAlert.DEFAULT_CENTER, unavailable.center)

        unavailable.onLocationPermissionDenied()
        assertEquals(LocateError.DENIED.message, unavailable.locateError)
    }

    @Test
    fun onSheetOpenedUsesCurrentLocationWhenPermittedAndFallsBackOtherwise() {
        val api = FakeAreaApi { ApiEnvelope(true, listOf(dto("1", "Cảnh báo")), null) }
        val foundLocator = FakeLocationSource(granted = true) {
            LocateOutcome.Found(LatLng(10.781234, 106.695432))
        }
        val permitted = AreaController(null, scope, api, foundLocator)
        permitted.onSheetOpened()
        assertTrue(permitted.usingCurrentLocation)
        assertEquals(LatLng(10.781234, 106.695432), permitted.center)
        assertEquals(listOf(QueryCall(null, null, 3)), api.calls)

        val fallbackApi = FakeAreaApi { ApiEnvelope(true, listOf(dto("2", "Mặc định")), null) }
        val failedLocator = FakeLocationSource(granted = true) {
            LocateOutcome.Failed(LocateError.UNAVAILABLE)
        }
        val fallback = AreaController(null, scope, fallbackApi, failedLocator)
        fallback.onSheetOpened()
        assertFalse(fallback.usingCurrentLocation)
        assertNull(fallback.locateError)
        assertEquals(AreaAlert.DEFAULT_CENTER, fallback.center)
        assertEquals(listOf(QueryCall(null, null, 3)), fallbackApi.calls)

        val deniedApi = FakeAreaApi { ApiEnvelope(true, emptyList(), null) }
        val deniedLocator = FakeLocationSource(granted = false) {
            LocateOutcome.Found(LatLng(10.8, 106.7))
        }
        val withoutPermission = AreaController(null, scope, deniedApi, deniedLocator)
        withoutPermission.onSheetOpened()
        assertEquals(0, deniedLocator.calls)
        assertEquals(AreaAlert.DEFAULT_CENTER, withoutPermission.center)
        assertEquals(1, deniedApi.calls.size)
    }

    @Test
    fun scopeCancellationIsNotConvertedIntoFailedState() {
        val localScope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
        val pending = CompletableDeferred<ApiEnvelope<List<AreaAlertDto?>>>()
        val api = FakeAreaApi { pending.await() }
        val controller = AreaController(null, localScope, api)

        controller.refresh()
        localScope.cancel()

        assertEquals(AreaLoad.Loading, controller.load)
        assertEquals(0, shownAlerts(controller))
    }
}
