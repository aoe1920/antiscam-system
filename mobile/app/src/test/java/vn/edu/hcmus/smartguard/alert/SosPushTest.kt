package vn.edu.hcmus.smartguard.alert

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.domain.RedAlert
import vn.edu.hcmus.smartguard.domain.SOS_WITHOUT_ENTITY

class SosPushTest {

    @Test
    fun missingOrBlankTypeIsSos() {
        for (type in listOf(null, "", "  ", "SOS", "sos", " SOS ")) {
            val data = mutableMapOf(
                "suspicious_entity" to "0365000111",
                "credit_score" to "15",
                "user_id" to "0900000001"
            )
            if (type != null) data["type"] = type
            val parsed = SosPush.parse(data, 0L)
            assertNotNull("type=$type", parsed)
            assertEquals("0365000111", parsed?.entity)
            assertEquals(15.0, parsed?.creditScore ?: -1.0, 0.001)
            assertEquals("0900000001", parsed?.actions?.callPhone)
        }
    }

    @Test
    fun theSosTheServerSendsTodayStillRaisesTheAlert() {
        val data = mapOf(
            "user_id" to "0900000001",
            "sender_name" to "Nguyễn Văn An",
            "suspicious_entity" to "0977000111",
            "credit_score" to "15.0",
            "lat" to "10.7626",
            "lng" to "106.6822",
            "message" to "Người thân (0900000001) tiếp xúc thực thể nguy hiểm: 0977000111",
            "title" to "CẢNH BÁO SOS KHẨN CẤP — SMARTGUARD"
        )
        val push = SosPush.parse(data, 0L)
        assertEquals(RedAlert("0977000111", 15.0, "Nguyễn Văn An (0900 000 001) vừa gặp đối tượng nguy hiểm."), push?.alert)
        assertEquals(SosAlertActions("0900000001", LatLng(10.7626, 106.6822)), push?.actions)
        assertNotNull(SosPush.parse(data - "sender_name" - "lat" - "lng", 0L))
    }

    @Test
    fun unknownTypeIsIgnored() {
        for (type in listOf("AREA_ALERT", "area_alert", "TEST", "SOS_V2", "RANDOM")) {
            val data = mapOf(
                "type" to type,
                "suspicious_entity" to "0365000111",
                "credit_score" to "5",
                "user_id" to "0900000001"
            )
            assertNull("type=$type", SosPush.parse(data, 0L))
        }
    }

    @Test
    fun areaAlertNeverBecomesSos() {
        val data = mapOf(
            "type" to "AREA_ALERT",
            "title" to "Canh bao 3 km",
            "lat" to "10.7626",
            "lng" to "106.6822"
        )
        assertNull(SosPush.parse(data, 0L))
    }

    @Test
    fun missingTypeWithBothEntityAndUserMissingIsIgnored() {
        assertNull(SosPush.parse(emptyMap(), 0L))
        assertNull(SosPush.parse(mapOf("suspicious_entity" to " ", "user_id" to ""), 0L))
        assertNotNull(SosPush.parse(mapOf("user_id" to "0900000001"), 0L))
    }

    @Test
    fun validCoordinatesOpenMaps() {
        assertEquals(LatLng(90.0, 180.0), SosPush.parseCoords("90", "180"))
        assertEquals(LatLng(-90.0, -180.0), SosPush.parseCoords("-90", "-180"))
        assertEquals(LatLng(0.0, 106.7), SosPush.parseCoords("0", "106.7"))
        val parsed = SosPush.parse(
            mapOf(
                "suspicious_entity" to "0365000111",
                "user_id" to "0900000001",
                "lat" to " 10.7626 ",
                "lng" to " 106.6822 "
            ),
            0L
        )
        assertEquals(LatLng(10.7626, 106.6822), parsed?.actions?.location)
        assertEquals(
            "https://www.google.com/maps/search/?api=1&query=10.7626,106.6822",
            parsed?.actions?.location?.let(AreaAlert::googleMapsUrl)
        )
    }

    @Test
    fun invalidCoordinatesAreDropped() {
        val badPairs = listOf(
            "90.0001" to "106.6",
            "-90.0001" to "106.6",
            "10.7" to "180.0001",
            "10.7" to "-180.0001",
            "NaN" to "106.6",
            "Infinity" to "106.6",
            "10.7" to "-Infinity",
            "" to "106.6",
            "10.7" to "",
            "abc" to "106.6",
            "10,76" to "106,68",
            "10.76" to null,
            null to "106.68"
        )
        for ((lat, lng) in badPairs) {
            assertNull("lat=$lat lng=$lng", SosPush.parseCoords(lat, lng))
        }
    }

    @Test
    fun nullIslandIsNotALocation() {
        assertNull(SosPush.parseCoords("0", "0"))
        assertNull(SosPush.parseCoords("0.0", "0.0"))
        assertNull(SosPush.parseCoords("-0.0", "0.0"))
        assertNotNull(AreaAlert.validCoords(0.0, 0.0))
        assertEquals(LatLng(0.0, 106.7), SosPush.parseCoords("0.0", "106.7"))
    }

    @Test
    fun freshSosLocationRespects24HourAnd60SecondFutureBounds() {
        val now = 1_800_000_000_000L
        val h24 = 24L * 60L * 60L * 1000L
        val s60 = 60L * 1000L
        assertTrue(SosPush.isFreshSosLocation(now, now))
        assertTrue(SosPush.isFreshSosLocation(now - h24, now))
        assertFalse(SosPush.isFreshSosLocation(now - h24 - 1L, now))
        assertTrue(SosPush.isFreshSosLocation(now + s60, now))
        assertFalse(SosPush.isFreshSosLocation(now + s60 + 1L, now))
        assertFalse(SosPush.isFreshSosLocation(0L, now))
        assertFalse(SosPush.isFreshSosLocation(-100L, now))
    }

    @Test
    fun delayedSentTimeFormatsOnlyWhenStrictlyOverTwoMinutes() {
        val now = 1_766_800_000_000L
        val twoMin = 120_000L
        assertNull(SosPush.formatDelayedSentTime(0L, now))
        assertNull(SosPush.formatDelayedSentTime(-1000L, now))
        assertNull(SosPush.formatDelayedSentTime(now - twoMin, now))
        assertNull(SosPush.formatDelayedSentTime(now + 60_000L, now))
        val formatted = SosPush.formatDelayedSentTime(now - twoMin - 1L, now)
        assertNotNull(formatted)
        assertTrue(formatted!!.startsWith("Gửi lúc "))
        assertTrue(formatted.contains(" ngày "))
    }

    @Test
    fun sanitizeSenderNameCleansControlBidiNewlinesAndCapsAt60() {
        assertNull(SosPush.sanitizeSenderName(null))
        assertNull(SosPush.sanitizeSenderName("   "))
        assertEquals("A", SosPush.sanitizeSenderName("A"))
        val sixty = "a".repeat(60)
        assertEquals(sixty, SosPush.sanitizeSenderName(sixty))
        assertEquals(sixty, SosPush.sanitizeSenderName("a".repeat(61)))
        assertEquals("Ba Noi", SosPush.sanitizeSenderName("  Ba\n\u202E Noi\t\u0007  "))
    }

    @Test
    fun validSenderNamePrefersAppSentenceOverServerMessage() {
        val parsed = SosPush.parse(
            mapOf(
                "user_id" to "0900000001",
                "sender_name" to "Mẹ",
                "suspicious_entity" to "0365000111",
                "credit_score" to "15",
                "message" to "Người thân (0900000001) tiếp xúc thực thể nguy hiểm: 0365000111"
            ),
            0L
        )
        assertEquals("Mẹ (0900 000 001) vừa gặp đối tượng nguy hiểm.", parsed?.reason)
    }

    @Test
    fun blankSenderNameUsesAppSentenceWithFallbackPerson() {
        val parsed = SosPush.parse(
            mapOf(
                "user_id" to "0900000001",
                "sender_name" to "  ",
                "suspicious_entity" to "0365000111",
                "credit_score" to "15",
                "message" to "Thong bao may chu"
            ),
            0L
        )
        assertEquals(SosMessage.forGuardian("0900000001"), parsed?.reason)
    }

    @Test
    fun anSosWithoutAnEntityNeverShowsUnknownToTheGuardian() {
        for (entity in listOf(null, "", "  ", "Không rõ", " Không rõ ")) {
            val data = mutableMapOf(
                "user_id" to "0900000001",
                "credit_score" to "10.0",
                "message" to "Người thân (0900000001) tiếp xúc thực thể nguy hiểm: Không rõ"
            )
            if (entity != null) data["suspicious_entity"] = entity
            val parsed = SosPush.parse(data, 0L)
            assertNotNull("entity='$entity'", parsed)
            assertNull("entity='$entity'", parsed?.entity)
            assertEquals("Người thân (0900 000 001) vừa bấm SOS. Hãy gọi lại ngay.", parsed?.reason)
            assertEquals("Người thân cần bạn hỗ trợ", parsed?.alert?.let(AlertSource.FAMILY::titleOf))
            assertEquals(parsed?.reason, parsed?.alert?.let(AlertSource.FAMILY::notice))
            assertEquals("0900000001", parsed?.actions?.callPhone)
        }
    }

    @Test
    fun whatTheSosButtonSendsWithoutAnEntityIsReadBackAsPressedByHand() {
        val parsed = SosPush.parse(mapOf("suspicious_entity" to SOS_WITHOUT_ENTITY, "user_id" to "0900000001"), 0L)
        assertNull(parsed?.entity)
    }

    @Test
    fun callTargetIsNeverTheSuspect() {
        val parsed = SosPush.parse(
            mapOf(
                "suspicious_entity" to "0365000111",
                "credit_score" to "10",
                "user_id" to "gg_123456"
            ),
            0L
        )
        assertNotNull(parsed)
        assertNull(parsed?.actions?.callPhone)
    }

    @Test
    fun validCallPhoneFormatsAreNormalized() {
        assertEquals("0901234567", SosPush.parseCallPhone("0901234567"))
        assertEquals("0901234567", SosPush.parseCallPhone("+84901234567"))
        assertEquals("0901234567", SosPush.parseCallPhone("84901234567"))
        assertEquals("0901234567", SosPush.parseCallPhone("090 123 4567"))
    }

    @Test
    fun invalidCallerHidesCallButton() {
        val invalid = listOf(
            null,
            "",
            "   ",
            "09012",
            "0901234567890",
            "gg_123456789",
            "ff15eb38-1980-4511-b637-70b6e04c41cb",
            "*100#",
            "090123456#"
        )
        for (raw in invalid) {
            assertNull("raw=$raw", SosPush.parseCallPhone(raw))
        }
    }
}
