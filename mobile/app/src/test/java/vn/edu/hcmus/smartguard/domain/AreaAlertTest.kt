package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.AreaAlertDto

class AreaAlertTest {

    @Test
    fun tidyAlertTitleMapsKnownIncidentLabelsAndTrimsFallback() {
        val cases = listOf(
            "Cảnh báo lừa đảo (DEPOSIT_SCAM): Lừa cọc phòng trọ hẻm 227" to "Lừa cọc: Lừa cọc phòng trọ hẻm 227",
            "Cảnh báo lừa đảo (TASK_SCAM):   Tuyển CTV " to "Việc nhẹ lương cao: Tuyển CTV",
            "Cảnh báo lừa đảo (AUTHORITY_IMPERSONATION): Gọi điện đe dọa" to "Mạo danh cơ quan: Gọi điện đe dọa",
            "Cảnh báo lừa đảo (IMPERSONATION): Giả danh công an" to "Giả danh công an",
            "Cảnh báo lừa đảo (PHISHING): " to "Đường dẫn giả",
            "Cảnh báo lừa đảo (XYZ):" to "Cảnh báo lừa đảo",
            "Cảnh báo lừa đảo (TASK_SCAM): Dòng 1\nDòng 2" to "Việc nhẹ lương cao: Dòng 1\nDòng 2",
            "Lừa cọc phòng Q.5" to "Lừa cọc phòng Q.5",
            "  Có (DEPOSIT_SCAM) ở giữa " to "Có (DEPOSIT_SCAM) ở giữa"
        )
        for ((input, expected) in cases) {
            assertEquals(input, expected, AreaAlert.tidyAlertTitle(input))
        }
    }

    @Test
    fun fromDtosKeepsValidItemsAndDropsNullOrMissingRequiredFields() {
        val alerts = AreaAlert.fromDtos(
            listOf(
                AreaAlertDto(
                    id = "a",
                    title = "Cảnh báo lừa đảo (TASK_SCAM): Nạp tiền",
                    lat = 10.76,
                    lng = 106.68,
                    distance_meters = 420.0,
                    risk_level = "CRITICAL"
                ),
                null,
                AreaAlertDto(id = null, title = "Thiếu id"),
                AreaAlertDto(id = " ", title = "Id rỗng"),
                AreaAlertDto(id = "b", title = null),
                AreaAlertDto(id = "c", title = "   ")
            )
        )
        assertEquals(1, alerts.size)
        val item = alerts.single()
        assertEquals("a", item.id)
        assertEquals("Việc nhẹ lương cao: Nạp tiền", item.title)
        assertEquals(LatLng(10.76, 106.68), item.coords)
        assertEquals(420.0, item.distanceMeters)
        assertEquals("CRITICAL", item.level)
        assertEquals(RiskTone.CRITICAL, item.tone)
        assertEquals("Nguy hiểm", item.levelLabel)
        assertEquals("420 m", item.distanceText)
        assertEquals("Nguy hiểm · 420 m", item.metaLine)
        assertEquals(emptyList<AreaAlert>(), AreaAlert.fromDtos(null))
    }

    @Test
    fun fromDtosDropsBothCoordsWhenOutOfRangeOrHalfMissingWhileKeepingAlert() {
        val alerts = AreaAlert.fromDtos(
            listOf(
                AreaAlertDto(id = "a", title = "Vĩ độ quá lớn", lat = 91.0, lng = 106.0),
                AreaAlertDto(id = "b", title = "Kinh độ quá nhỏ", lat = -33.9, lng = -181.0),
                AreaAlertDto(id = "c", title = "NaN", lat = 10.0, lng = Double.NaN),
                AreaAlertDto(id = "d", title = "Vô cực", lat = Double.POSITIVE_INFINITY, lng = 106.0),
                AreaAlertDto(id = "e", title = "Thiếu kinh độ", lat = 10.76, lng = null),
                AreaAlertDto(id = "f", title = "Gốc tọa độ", lat = 0.0, lng = 0.0),
                AreaAlertDto(id = "g", title = "Biên hợp lệ", lat = -90.0, lng = 180.0)
            )
        )
        assertEquals(7, alerts.size)
        assertNull(alerts[0].coords)
        assertNull(alerts[1].coords)
        assertNull(alerts[2].coords)
        assertNull(alerts[3].coords)
        assertNull(alerts[4].coords)
        assertEquals(LatLng(0.0, 0.0), alerts[5].coords)
        assertEquals(LatLng(-90.0, 180.0), alerts[6].coords)
    }

    @Test
    fun formatDistanceHandlesMetersKilometersAndInvalidValues() {
        val cases = listOf(
            0.0 to "0 m",
            419.6 to "420 m",
            999.4 to "999 m",
            1000.0 to "1 km",
            2350.0 to "2,4 km",
            2450.0 to "2,5 km",
            null to "",
            Double.NaN to "",
            Double.POSITIVE_INFINITY to "",
            Double.NEGATIVE_INFINITY to "",
            -5.0 to ""
        )
        for ((meters, expected) in cases) {
            assertEquals("meters=$meters", expected, AreaAlert.formatDistance(meters))
        }
    }

    @Test
    fun riskToneAndDisplayedVietnameseLevelAreConsistent() {
        val cases = listOf(
            Triple("CRITICAL", RiskTone.CRITICAL, "Nguy hiểm"),
            Triple("HIGH_RISK", RiskTone.HIGH_RISK, "Nguy cơ cao"),
            Triple("CAUTION", RiskTone.CAUTION, "Thận trọng"),
            Triple("SAFE", RiskDisplay.of("SAFE", null, null).tone, "An toàn"),
            Triple(null, RiskTone.UNKNOWN, "Chưa rõ"),
            Triple("OTHER", RiskTone.UNKNOWN, "Chưa rõ")
        )
        for ((rawLevel, expectedTone, expectedLabel) in cases) {
            val alert = AreaAlert.fromDtos(
                listOf(AreaAlertDto(id = "x", title = "Cảnh báo", risk_level = rawLevel, distance_meters = null))
            ).single()
            assertEquals("tone for $rawLevel", expectedTone, alert.tone)
            assertEquals("label for $rawLevel", expectedLabel, alert.levelLabel)
            assertEquals(expectedLabel, alert.metaLine)
        }
    }

    @Test
    fun roundedForQueryRoundsToThreeDecimalsAndNormalizesNegativeZero() {
        assertEquals(LatLng(10.763, 106.682), AreaAlert.DEFAULT_CENTER.roundedForQuery())
        assertEquals(LatLng(-33.869, 151.209), LatLng(-33.8688, 151.2093).roundedForQuery())
        val zero = LatLng(-0.0001, 0.0004).roundedForQuery()
        assertEquals(0.0.toBits(), zero.lat.toBits())
        assertEquals(0.0.toBits(), zero.lng.toBits())
    }

    @Test
    fun freshLocationChecksTenMinuteWindow() {
        val now = 2_000_000L
        assertTrue(AreaAlert.isFreshLocation(now, now))
        assertTrue(AreaAlert.isFreshLocation(now - AreaAlert.LOCATION_MAX_AGE_MS, now))
        assertFalse(AreaAlert.isFreshLocation(now - AreaAlert.LOCATION_MAX_AGE_MS - 1L, now))
        assertFalse(AreaAlert.isFreshLocation(0L, now))
        assertTrue(AreaAlert.isFreshLocation(now + 30_000L, now))
        assertFalse(AreaAlert.isFreshLocation(now + 120_000L, now))
    }

    @Test
    fun bellBadgeAndAccessibilityDescriptionReflectAlertCount() {
        assertNull(AreaAlert.formatAlertBadge(0))
        assertNull(AreaAlert.formatAlertBadge(-2))
        assertEquals("1", AreaAlert.formatAlertBadge(1))
        assertEquals("9", AreaAlert.formatAlertBadge(9))
        assertEquals("9+", AreaAlert.formatAlertBadge(10))
        assertEquals("9+", AreaAlert.formatAlertBadge(42))

        assertEquals("Cảnh báo quanh bạn", AreaAlert.bellDescription(0))
        assertEquals("Cảnh báo quanh bạn, 3 cảnh báo", AreaAlert.bellDescription(3))
        assertEquals("Cảnh báo quanh bạn, 12 cảnh báo", AreaAlert.bellDescription(12))
    }

    @Test
    fun googleMapsUrlAndLocateMessagesMatchAppWording() {
        assertEquals(
            "https://www.google.com/maps/search/?api=1&query=10.763,106.683",
            AreaAlert.googleMapsUrl(LatLng(10.763, 106.683))
        )
        for (error in LocateError.entries) {
            assertFalse(error.message.contains("Trình duyệt", ignoreCase = true))
            assertFalse(error.message.contains("—"))
            assertTrue(error.message.isNotBlank())
        }
    }
}
