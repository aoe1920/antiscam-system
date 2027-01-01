package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AreaAlertFilterTest {
    private val center = LatLng(10.7626, 106.6822)
    private val now = 1_800_000_000_000L

    private fun sampleData(
        type: String = "AREA_ALERT",
        id: String = "alert-1",
        lat: String = "10.76",
        lng: String = "106.68",
        radius: String = "3000"
    ) = mapOf(
        "type" to type,
        "alert_id" to id,
        "title" to "Cảnh báo lừa đảo gần bạn",
        "body" to "Lừa đặt cọc",
        "lat" to lat,
        "lng" to lng,
        "radius_m" to radius,
        "risk_level" to "CRITICAL"
    )

    @Test
    fun showsAt2900MetersAndSuppressesAt3100Meters() {
        val alert = AreaAlertFilter.parse(sampleData(lat = "10.7626", lng = "106.6822"))!!
        // ~0.02608 deg latitude ~= 2.9 km
        val near = DeviceFix(LatLng(10.7626 + 0.02608, 106.6822), now - 60_000L)
        // ~0.02788 deg latitude ~= 3.1 km
        val far = DeviceFix(LatLng(10.7626 + 0.02788, 106.6822), now - 60_000L)

        val dNear = GeoDistance.meters(near.coords, alert.location)
        val dFar = GeoDistance.meters(far.coords, alert.location)
        assertTrue("dNear=$dNear", dNear in 2800.0..2999.0)
        assertTrue("dFar=$dFar", dFar in 3001.0..3200.0)

        assertTrue(AreaAlertFilter.shouldShow(alert, enabled = true, alreadySeen = false, deviceFix = near, nowMs = now))
        assertFalse(AreaAlertFilter.shouldShow(alert, enabled = true, alreadySeen = false, deviceFix = far, nowMs = now))
    }

    @Test
    fun respectsToggleSeenMissingPermissionAndStaleLocation() {
        val alert = AreaAlertFilter.parse(sampleData(lat = "10.7626", lng = "106.6822"))!!
        val freshFix = DeviceFix(center, now - 10_000L)
        val staleFix = DeviceFix(center, now - AreaAlertFilter.MAX_LOCATION_AGE_MS - 1_000L)

        assertFalse(AreaAlertFilter.shouldShow(alert, enabled = false, alreadySeen = false, deviceFix = freshFix, nowMs = now))
        assertFalse(AreaAlertFilter.shouldShow(alert, enabled = true, alreadySeen = true, deviceFix = freshFix, nowMs = now))
        assertFalse(AreaAlertFilter.shouldShow(alert, enabled = true, alreadySeen = false, deviceFix = null, nowMs = now))
        assertFalse(AreaAlertFilter.shouldShow(alert, enabled = true, alreadySeen = false, deviceFix = staleFix, nowMs = now))
        assertNull(AreaAlertFilter.parse(sampleData(type = "SOS")))
        assertNull(AreaAlertFilter.parse(sampleData(lat = "bad")))
        assertNotNull(AreaAlertFilter.parse(sampleData()))
        assertEquals("area-alerts-v1", AreaAlertFilter.TOPIC_AREA_ALERTS)
    }
}
