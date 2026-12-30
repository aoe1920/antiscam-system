package vn.edu.hcmus.smartguard.service.notification

import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.ReportedMessages
import vn.edu.hcmus.smartguard.domain.ReportedStorage

class MessageGuardTest {
    private val alerts = mutableListOf<String>()
    private val sources = mutableListOf<AlertSource>()
    private val sos = mutableListOf<String>()
    private val lookups = mutableListOf<String>()
    private val checked = mutableListOf<String>()
    private var clock = 1_000_000L
    private var contacts = emptySet<String>()
    private var answer: (String, String) -> VerificationDto = { type, value -> verdict(type, value, 5.0, "CRITICAL") }
    private var failSos = false
    private var hasOwner = true
    private var sosAnswered = CompletableDeferred(Unit)
    private val storage = object : ReportedStorage {
        private var keys = emptyList<String>()
        override fun read(): List<String> = keys
        override fun write(keys: List<String>) {
            this.keys = keys
        }
    }
    private var guard = newGuard()

    private fun newGuard() = MessageGuard(
        sosScope = CoroutineScope(Dispatchers.Unconfined),
        isInContacts = { it in contacts },
        lookup = { type, value -> lookups += value; answer(type, value) },
        showAlert = { source, value, _ -> sources += source; alerts += value },
        sendSos = { value, _ -> sos += value; sosAnswered.await(); if (failSos) throw IOException("offline"); hasOwner },
        reported = ReportedMessages(storage),
        now = { clock },
        onChecked = { checked += it.risk_level }
    )

    private fun verdict(type: String, value: String, score: Double, level: String) =
        VerificationDto(type, value, score, level, level == "CRITICAL", 0, "m")

    private fun receive(text: String, source: AlertSource = AlertSource.MESSAGE, sentAt: Long = 0L) =
        runBlocking { guard.handle(source, text, sentAt) }

    private fun restartThePhone() {
        guard = newGuard()
        listOf(alerts, sos, lookups, checked).forEach { it.clear() }
        clock += 24 * 60 * 60 * 1000L
    }

    @Test
    fun aDangerousMessageShowsTheAlertAndSendsSos() {
        for (text in listOf("Goi 0900000001", "STK: 1234567890123", "Bam https://vcb-xacminh.top/login")) receive(text)
        val expected = listOf("0900000001", "1234567890123", "https://vcb-xacminh.top/login")
        assertEquals(expected, alerts)
        assertEquals(expected, sos)
    }

    @Test
    fun theAlertSaysWhetherAMessageOrAnEmailWasDangerous() {
        receive("Goi 0900000001", AlertSource.MESSAGE)
        receive("Bam https://a.top", AlertSource.EMAIL)
        assertEquals(listOf(AlertSource.MESSAGE, AlertSource.EMAIL), sources)
    }

    @Test
    fun aLinkFromAMessageIsNotKeptInThePersonalHistory() {
        assertNull(SmartGuardNotificationListenerService.ownerOf("domain", "0900000001"))
        for (type in listOf("phone_number", "bank_account")) {
            assertEquals(type, "0900000001", SmartGuardNotificationListenerService.ownerOf(type, "0900000001"))
            assertNull(type, SmartGuardNotificationListenerService.ownerOf(type, null))
        }
    }

    @Test
    fun onlyGmailCountsAsEmail() {
        val email = SmartGuardNotificationListenerService.MONITORED_PACKAGES
            .filter { SmartGuardNotificationListenerService.sourceOf(it) == AlertSource.EMAIL }
        assertEquals(listOf("com.google.android.gm"), email)
        assertEquals(AlertSource.MESSAGE, SmartGuardNotificationListenerService.sourceOf("com.zing.zalo"))
    }

    @Test
    fun oneMessageSendsAtMostOneSos() {
        receive("Goi 0900000001 hoac 0900000002, bam https://a.top")
        assertEquals(3, alerts.size)
        assertEquals(listOf("0900000001"), sos)
    }

    @Test
    fun sosCarriesOnlyTheIdentifierNeverTheMessage() {
        receive("Bi mat gia dinh, goi 0900000001 ngay")
        assertEquals(listOf("0900000001"), sos)
        assertFalse((sos + lookups).any { "Bi mat" in it })
    }

    @Test
    fun theSameSenderIsNotReportedAgainWithinFiveMinutes() {
        receive("Goi 0900000001")
        clock += 5 * 60 * 1000L
        receive("Goi lai 0900000001")
        assertEquals(1, sos.size)
        clock += 1
        receive("Goi lai 0900000001")
        assertEquals(2, sos.size)
    }

    @Test
    fun anOldMessageShownAgainAfterARestartIsNotReportedTwice() {
        receive("Goi 0900000001 hoac 0900000002, bam https://a.top", sentAt = 500_000L)
        assertEquals(1, sos.size)
        restartThePhone()
        receive("Goi 0900000001 hoac 0900000002, bam https://a.top", sentAt = 500_000L)
        assertEquals(0, lookups.size + alerts.size + sos.size)
    }

    @Test
    fun aNewMessageWithTheSameLinkIsStillReportedAfterFiveMinutes() {
        receive("Bam https://a.top", sentAt = 500_000L)
        receive("Nhac lai: https://a.top", sentAt = 600_000L)
        assertEquals(1, sos.size)
        clock += 5 * 60 * 1000L + 1
        receive("Nhac lai: https://a.top", sentAt = 700_000L)
        assertEquals(2, sos.size)
        assertEquals(2, alerts.size)
    }

    @Test
    fun aRepeatWithinFiveMinutesIsNotReportedAfterARestartEither() {
        receive("Bam https://a.top", sentAt = 500_000L)
        receive("Nhac lai: https://a.top", sentAt = 600_000L)
        restartThePhone()
        receive("Nhac lai: https://a.top", sentAt = 600_000L)
        assertEquals(0, alerts.size + sos.size)
    }

    @Test
    fun aRepeatThatArrivesWhileTheSosIsStillBeingSentIsRememberedToo() {
        sosAnswered = CompletableDeferred()
        receive("Bam https://a.top", sentAt = 500_000L)
        receive("Nhac lai: https://a.top", sentAt = 600_000L)
        sosAnswered.complete(Unit)
        restartThePhone()
        receive("Bam https://a.top", sentAt = 500_000L)
        receive("Nhac lai: https://a.top", sentAt = 600_000L)
        assertEquals(0, alerts.size + sos.size)
    }

    @Test
    fun theSameMessageUpdatedLongAfterIsNotReportedTwice() {
        receive("Bam https://a.top", sentAt = 500_000L)
        clock += 60 * 60 * 1000L
        receive("Bam https://a.top", sentAt = 500_000L)
        assertEquals(1, sos.size)
    }

    @Test
    fun aMessageWhoseSosFailedIsReportedAgainAfterARestart() {
        failSos = true
        receive("Bam https://a.top", sentAt = 500_000L)
        failSos = false
        restartThePhone()
        receive("Bam https://a.top", sentAt = 500_000L)
        assertEquals(1, sos.size)
        restartThePhone()
        receive("Bam https://a.top", sentAt = 500_000L)
        assertEquals(0, alerts.size + sos.size)
    }

    @Test
    fun aMessageWithNobodyToSendForIsNotMarkedAsReported() {
        hasOwner = false
        receive("Bam https://a.top", sentAt = 500_000L)
        restartThePhone()
        receive("Bam https://a.top", sentAt = 500_000L)
        assertEquals(1, alerts.size)
    }

    @Test
    fun aMessageWithoutATimeKeepsTheFiveMinuteRule() {
        receive("Bam https://a.top")
        receive("Bam https://a.top")
        assertEquals(1, sos.size)
        restartThePhone()
        receive("Bam https://a.top")
        assertEquals(1, sos.size)
    }

    @Test
    fun onlyDangerousVerdictsRaiseAnything() {
        val quiet = listOf(100.0 to "SAFE", 65.0 to "CAUTION", 25.0 to "HIGH_RISK", 50.0 to "UNVERIFIED_OFFLINE")
        quiet.forEachIndexed { index, (score, level) ->
            answer = { type, value -> verdict(type, value, score, level) }
            receive("Goi 090000001$index")
        }
        assertEquals(4, lookups.size)
        assertEquals(quiet.map { it.second }, checked)
        assertEquals(0, alerts.size + sos.size)
    }

    @Test
    fun contactsAreSkipped() {
        contacts = setOf("0900000001")
        receive("Goi 0900000001")
        assertEquals(0, lookups.size + alerts.size + sos.size)
    }

    @Test
    fun anUnansweredCheckIsTriedAgainNextTime() {
        answer = { type, value -> verdict(type, value, 50.0, "UNVERIFIED_OFFLINE") }
        receive("Goi 0900000001")
        answer = { _, _ -> throw IOException("offline") }
        receive("Goi 0900000001")
        answer = { type, value -> verdict(type, value, 5.0, "CRITICAL") }
        receive("Goi 0900000001")
        assertEquals(1, sos.size)
    }

    @Test
    fun aFailedSosDoesNotHideTheAlertOrStopLaterMessages() {
        failSos = true
        receive("Goi 0900000001")
        receive("Goi 0900000002")
        assertEquals(listOf("0900000001", "0900000002"), alerts)
        assertEquals(2, sos.size)
    }
}
