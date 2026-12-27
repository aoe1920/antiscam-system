package vn.edu.hcmus.smartguard.domain

import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.io.IOException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class SosOutcomeTest {
    private val offline = "Người bảo hộ đang ngoại tuyến. SOS sẽ tới khi máy họ có mạng lại."
    private val nobody = "Chưa có người bảo hộ nào nhận SOS. Hãy liên kết ở tab Gia đình."
    private val failed = "Không gửi được SOS tới người bảo hộ. Hãy gọi trực tiếp cho người thân."
    private val cooldown = "Yêu cầu SOS vừa được xử lý. Đợi 10 giây rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân."
    private val network = "Không gửi được SOS. Kiểm tra mạng rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân."

    private fun sent(count: Int) = "Đã gửi SOS tới $count người bảo hộ."

    private fun delivery(phone: Any?, status: Any?) = mapOf("guardian_phone" to phone, "delivery_status" to status)

    private fun response(vararg deliveries: Map<String, Any?>) =
        mapOf<String, Any?>("success" to true, "deliveries" to deliveries.toList())

    @Test
    fun countsGuardiansAtZeroOneTwoAndMany() {
        assertEquals(nobody, SosOutcome.fromResponse(response()))
        for (count in listOf(1, 2, 3, 10, 100)) {
            val body = response(*Array(count) { delivery("09%08d".format(it), "SENT") })
            assertEquals("count=$count", sent(count), SosOutcome.fromResponse(body))
        }
    }

    @Test
    fun everyStatusCombinationUpToThreeGuardians() {
        val statuses = listOf("SENT", "PENDING", "FAILED")
        var combinations = listOf(emptyList<String>())
        repeat(3) {
            combinations = combinations.flatMap { head -> statuses.map { head + it } }
            for (combo in combinations) {
                val expected = when {
                    "SENT" in combo -> sent(combo.count { it == "SENT" })
                    "PENDING" in combo -> offline
                    else -> failed
                }
                val body = response(*combo.mapIndexed { i, s -> delivery("090000000$i", s) }.toTypedArray())
                assertEquals("combo=$combo", expected, SosOutcome.fromResponse(body))
            }
        }
    }

    @Test
    fun oneGuardianWithSeveralDevicesIsCountedOnce() {
        val twoSent = response(delivery("0900000001", "SENT"), delivery("0900000001", "SENT"))
        val oneSent = response(delivery("0900000001", "FAILED"), delivery("0900000001", "SENT"))
        val mixed = response(
            delivery("0900000001", "SENT"),
            delivery("0900000001", "SENT"),
            delivery("0900000002", "SENT"),
            delivery("0900000003", "PENDING")
        )
        assertEquals(sent(1), SosOutcome.fromResponse(twoSent))
        assertEquals(sent(1), SosOutcome.fromResponse(oneSent))
        assertEquals(sent(2), SosOutcome.fromResponse(mixed))
    }

    @Test
    fun sentDeliveryWithoutPhoneStillCountsAsSomeoneNotified() {
        assertEquals(sent(1), SosOutcome.fromResponse(response(delivery(null, "SENT"))))
    }

    @Test
    fun statusIgnoresCaseAndSurroundingSpaces() {
        assertEquals(sent(1), SosOutcome.fromResponse(response(delivery("0900000001", " sent "))))
        assertEquals(offline, SosOutcome.fromResponse(response(delivery("0900000001", "pending"))))
        assertEquals(failed, SosOutcome.fromResponse(response(delivery("0900000001", "Failed"))))
    }

    @Test
    fun unknownStatusNeverClaimsSuccess() {
        for (status in listOf(null, "", " ", "QUEUED", "SENT_ERROR", "NOT_SENT", 1.0, true)) {
            assertEquals("status=$status", failed, SosOutcome.fromResponse(response(delivery("0900000001", status))))
        }
    }

    @Test
    fun malformedDeliveriesNeverClaimSuccessOrCrash() {
        assertEquals(failed, SosOutcome.fromResponse(emptyMap()))
        assertEquals(failed, SosOutcome.fromResponse(mapOf("success" to true)))
        for (value in listOf(null, "SENT", 1.0, true, mapOf("delivery_status" to "SENT"))) {
            val body = mapOf("success" to true, "deliveries" to value)
            assertEquals("deliveries=$value", failed, SosOutcome.fromResponse(body))
        }
        for (item in listOf(null, "SENT", 1.0, emptyMap<String, Any>(), listOf("SENT"))) {
            val body = mapOf("success" to true, "deliveries" to listOf(item))
            assertEquals("item=$item", failed, SosOutcome.fromResponse(body))
        }
    }

    @Test
    fun serverMessageCannotOverrideDeliveries() {
        val body = response() + ("message" to "Đã phát tín hiệu SOS đến 1 người bảo hộ liên kết thành công")
        assertEquals(nobody, SosOutcome.fromResponse(body))
    }

    @Test
    fun successFalseIsAlwaysAFailure() {
        val body = response(delivery("0900000001", "SENT")) + ("success" to false)
        assertEquals(failed, SosOutcome.fromResponse(body))
    }

    @Test
    fun readsTheExactJsonShapeProducedByTheBackend() {
        val json = """{"success":true,"alert_id":"sos_1","deliveries":[
            {"alert_id":"sos_1","guardian_phone":"0900000001","fcm_message_id":"m","delivery_status":"SENT","delivered_at":"t","note":"n"},
            {"alert_id":"sos_1","guardian_phone":"0900000002","fcm_message_id":null,"delivery_status":"FAILED","delivered_at":null,"note":"n"}],
            "message":"m","sent_time":"t"}"""
        val body: Map<String, Any?> = Gson().fromJson(json, object : TypeToken<Map<String, Any?>>() {}.type)
        assertEquals(sent(1), SosOutcome.fromResponse(body))
    }

    @Test
    fun only429IsReportedAsCooldown() {
        fun http(code: Int) = HttpException(Response.error<Any>(code, "{}".toResponseBody()))
        assertEquals(cooldown, SosOutcome.fromError(http(429)))
        for (code in listOf(400, 401, 403, 404, 422, 428, 430, 500, 502, 503, 504)) {
            assertEquals("code=$code", network, SosOutcome.fromError(http(code)))
        }
    }

    @Test
    fun connectionProblemsAskToCheckTheNetwork() {
        for (error in listOf(IOException(), SocketTimeoutException(), UnknownHostException(), IllegalStateException("429"))) {
            assertEquals("error=$error", network, SosOutcome.fromError(error))
        }
    }

    @Test
    fun successFalseWithoutDeliveriesStillReportsFailure() {
        val bodies = listOf(
            mapOf<String, Any?>("success" to false),
            mapOf<String, Any?>("success" to false, "deliveries" to null),
            mapOf<String, Any?>("success" to false, "deliveries" to emptyList<Any>())
        )
        for (body in bodies) {
            assertEquals("body=$body", failed, SosOutcome.fromResponse(body))
        }
    }

    @Test
    fun pendingDeliveryWithoutPhoneStillReportsOffline() {
        for (status in listOf("PENDING", " pending ")) {
            val body = response(delivery(null, status))
            assertEquals("status='$status'", offline, SosOutcome.fromResponse(body))
        }
    }

    @Test
    fun validSentDeliveryIsNotHiddenByMalformedSiblingEntries() {
        val body = mapOf<String, Any?>(
            "success" to true,
            "deliveries" to listOf(null, "bad", 1.0, delivery("0900000001", "SENT"))
        )
        assertEquals(sent(1), SosOutcome.fromResponse(body))
    }

    @Test
    fun sameGuardianWithDifferentPhoneFormatsIsCountedOnce() {
        val body = response(delivery("0900000001", "SENT"), delivery("+84900000001", "SENT"))
        assertEquals(sent(1), SosOutcome.fromResponse(body))
    }

    private fun deliveryWithChannel(phone: Any?, status: Any?, channel: Any?) =
        mapOf("guardian_phone" to phone, "delivery_status" to status, "channel" to channel)

    private fun webOnlySent(count: Int) =
        "Mới báo được trên trình duyệt của $count người bảo hộ, điện thoại của họ chưa nhận. Hãy gọi trực tiếp cho người thân."

    @Test
    fun fcmChannelAndMissingChannelKeyBothCountAsPhoneSent() {
        assertEquals(sent(1), SosOutcome.fromResponse(response(deliveryWithChannel("0900000001", "SENT", "FCM"))))
        assertEquals(sent(1), SosOutcome.fromResponse(response(deliveryWithChannel("0900000001", "SENT", " fcm "))))
        assertEquals(sent(1), SosOutcome.fromResponse(response(delivery("0900000001", "SENT"))))
    }

    @Test
    fun presentChannelKeyWithInvalidOrUnknownValueIsIgnored() {
        for (channel in listOf<Any?>(null, "", "  ", 123, true, "SMS", "EMAIL")) {
            assertEquals(
                "sent channel=$channel",
                failed,
                SosOutcome.fromResponse(response(deliveryWithChannel("0900000001", "SENT", channel)))
            )
            assertEquals(
                "pending channel=$channel",
                failed,
                SosOutcome.fromResponse(response(deliveryWithChannel("0900000001", "PENDING", channel)))
            )
        }
    }

    @Test
    fun webPushSentWithoutPhoneSentNeverClaimsPhoneSuccess() {
        assertEquals(
            webOnlySent(1),
            SosOutcome.fromResponse(response(deliveryWithChannel("0900000001", "SENT", "WEB_PUSH")))
        )
        assertEquals(
            webOnlySent(2),
            SosOutcome.fromResponse(
                response(
                    deliveryWithChannel("0900000001", "FAILED", "FCM"),
                    deliveryWithChannel("0900000001", "SENT", "WEB_PUSH"),
                    deliveryWithChannel("0900000002", "SENT", "web_push")
                )
            )
        )
    }

    @Test
    fun webPushPendingDoesNotClaimOfflineAndFcmPendingOverridesWebPushSent() {
        assertEquals(
            failed,
            SosOutcome.fromResponse(response(deliveryWithChannel("0900000001", "PENDING", "WEB_PUSH")))
        )
        assertEquals(
            offline,
            SosOutcome.fromResponse(
                response(
                    deliveryWithChannel("0900000001", "PENDING", "FCM"),
                    deliveryWithChannel("0900000002", "SENT", "WEB_PUSH")
                )
            )
        )
        assertEquals(
            offline,
            SosOutcome.fromResponse(response(delivery("0900000001", "PENDING")))
        )
    }

    @Test
    fun countsOnlyDistinctFcmGuardiansWhenWebPushAlsoSucceeds() {
        val body = response(
            deliveryWithChannel("0900000002", "SENT", "FCM"),
            deliveryWithChannel("0900000001", "SENT", "WEB_PUSH"),
            deliveryWithChannel("0900000002", "SENT", "WEB_PUSH")
        )
        assertEquals(sent(1), SosOutcome.fromResponse(body))
    }

    @Test
    fun rateLimitExceeded429UsesDifferentMessageFromCooldown() {
        fun http429(json: String) = HttpException(Response.error<Any>(429, json.toResponseBody()))
        val rateMsg = SosOutcome.fromError(http429("""{"detail":{"code":"RATE_LIMIT_EXCEEDED","message":"Too many requests"}}"""))
        val cooldownMsg = SosOutcome.fromError(http429("""{"detail":{"code":"SOS_COOLDOWN_ACTIVE","message":"Wait 10s"}}"""))
        val emptyMsg = SosOutcome.fromError(http429(""))
        assertEquals(cooldown, cooldownMsg)
        assertEquals(cooldown, emptyMsg)
        assertEquals(
            "Bạn đang gửi quá nhanh. Đợi một lát rồi thử lại, nếu gấp hãy gọi trực tiếp cho người thân.",
            rateMsg
        )
    }
}
