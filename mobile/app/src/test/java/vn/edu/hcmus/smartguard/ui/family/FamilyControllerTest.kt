package vn.edu.hcmus.smartguard.ui.family

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import java.io.IOException
import java.time.Instant
import java.util.Collections
import kotlinx.coroutines.CompletableDeferred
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
import vn.edu.hcmus.smartguard.data.local.AlertSeen
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.FamilyAlertDto
import vn.edu.hcmus.smartguard.data.remote.FamilyAlertsDto
import vn.edu.hcmus.smartguard.data.remote.FamilyApi
import vn.edu.hcmus.smartguard.data.remote.FamilyDto
import vn.edu.hcmus.smartguard.data.remote.FamilyInviteDto
import vn.edu.hcmus.smartguard.data.remote.FamilyLeavePayload
import vn.edu.hcmus.smartguard.data.remote.FamilyMemberDto
import vn.edu.hcmus.smartguard.data.remote.FamilyMemberPayload
import vn.edu.hcmus.smartguard.data.remote.FamilyMutePayload
import vn.edu.hcmus.smartguard.data.remote.FamilyRespondPayload
import vn.edu.hcmus.smartguard.data.remote.FamilyViewDto
import vn.edu.hcmus.smartguard.data.remote.OldLinkApi
import vn.edu.hcmus.smartguard.data.remote.OldLinkDto
import vn.edu.hcmus.smartguard.data.remote.OldLinksDto

class FamilyControllerTest {
    private val an = "0900000001"
    private val binh = "0900000002"
    private val late = "2026-12-28T03:00:00Z"
    private val early = "2026-12-28T02:00:00Z"

    private class MemorySeen : AlertSeen {
        val times = mutableMapOf<String, Long>()
        override fun read(phone: String): Long = times[phone] ?: 0L
        override fun write(phone: String, at: Long) {
            times[phone] = at
        }
    }

    private class FakeFamilyApi : FamilyApi {
        val sent = mutableListOf<Any>()
        val views = mutableListOf<String>()
        val alertCalls = mutableListOf<String>()
        var view: suspend (String) -> ApiEnvelope<FamilyViewDto> = { ApiEnvelope(true, FamilyViewDto(), null) }
        var alerts: suspend (String) -> ApiEnvelope<FamilyAlertsDto> = { ApiEnvelope(true, FamilyAlertsDto(), null) }
        var answer: suspend () -> ApiEnvelope<JsonElement> = { ApiEnvelope(true, JsonObject(), null) }

        override suspend fun view(phone: String): ApiEnvelope<FamilyViewDto> {
            views += phone
            return view.invoke(phone)
        }

        override suspend fun alerts(phone: String, limit: Int): ApiEnvelope<FamilyAlertsDto> {
            alertCalls += phone
            return alerts.invoke(phone)
        }

        private suspend fun record(body: Any): ApiEnvelope<JsonElement> {
            sent += body
            return answer()
        }

        override suspend fun invite(body: FamilyMemberPayload) = record("invite" to body)
        override suspend fun myCode(body: vn.edu.hcmus.smartguard.data.remote.FamilyPhonePayload) = error("unused")
        override suspend fun inviteByCode(body: vn.edu.hcmus.smartguard.data.remote.FamilyInviteByCodePayload) = record("inviteByCode" to body)
        override suspend fun setHistoryAccess(body: vn.edu.hcmus.smartguard.data.remote.FamilyHistoryAccessPayload) = record("historyAccess" to body)
        override suspend fun sharedHistory(phone: String, memberPhone: String, limit: Int) = error("unused")
        override suspend fun respond(body: FamilyRespondPayload) = record(body)
        override suspend fun leave(body: FamilyLeavePayload) = record(body)
        override suspend fun remove(body: FamilyMemberPayload) = record("remove" to body)
        override suspend fun mute(body: FamilyMutePayload) = record(body)
    }

    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Unconfined + CoroutineExceptionHandler { _, error -> uncaught += error }
    )
    private val api = FakeFamilyApi()
    private val seen = MemorySeen()
    private var oldLinks: suspend (String) -> ApiEnvelope<OldLinksDto> = { ApiEnvelope(true, OldLinksDto(), null) }
    private val oldLinkCalls = mutableListOf<String>()
    private val oldLinkApi = object : OldLinkApi {
        override suspend fun links(phone: String): ApiEnvelope<OldLinksDto> {
            oldLinkCalls += phone
            return oldLinks(phone)
        }
    }
    private val controller = FamilyController(scope, seen, api, oldLinkApi)

    @After
    fun tearDown() {
        scope.cancel()
        assertEquals(emptyList<Throwable>(), uncaught.toList())
    }

    private fun home(me: String = an) = ApiEnvelope(
        true,
        FamilyViewDto(
            FamilyDto(
                id = "f-1",
                is_owner = true,
                members = listOf(
                    FamilyMemberDto(me, "Người nhà", "active", is_owner = true, is_me = true),
                    FamilyMemberDto(binh, "Bình", "active")
                )
            )
        ),
        null
    )

    private fun alerts(vararg at: String) = ApiEnvelope(
        true,
        FamilyAlertsDto(at.mapIndexed { index, time -> FamilyAlertDto("a-$index", binh, "Bình", "0977000111", 0.0, time) }),
        null
    )

    private fun millis(at: String) = Instant.parse(at).toEpochMilli()

    private fun bad(code: Int, detail: String) =
        HttpException(Response.error<Any>(code, """{"detail":"$detail"}""".toResponseBody(null)))

    private fun linkedWith(name: String) =
        ApiEnvelope(true, OldLinksDto(guardians = listOf(OldLinkDto("0900000009", name, true))), null)

    @Test
    fun oldLinksAreShownForTheSignedInAccountOnly() {
        api.view = { home(it) }
        oldLinks = { linkedWith(if (it == an) "Cô Sáu" else "Chú Bảy") }
        controller.follow(an)
        assertTrue("Cô Sáu" in controller.oldLinkNotes.single())

        val slow = CompletableDeferred<Unit>()
        oldLinks = { withContext(NonCancellable) { slow.await() }; linkedWith("Cô Sáu") }
        controller.refresh()
        oldLinks = { ApiEnvelope(true, OldLinksDto(), null) }
        controller.follow(binh)
        slow.complete(Unit)
        assertEquals(emptyList<String>(), controller.oldLinkNotes)

        controller.follow(null)
        assertEquals(emptyList<String>(), controller.oldLinkNotes)
        assertEquals(listOf(an, an, binh), oldLinkCalls)
    }

    @Test
    fun theFamilyStillLoadsWhenOldLinksCannotBeRead() {
        api.view = { home() }
        oldLinks = { throw IOException("offline") }
        controller.follow(an)
        assertTrue(controller.load is FamilyLoad.Ready)
        assertEquals(emptyList<String>(), controller.oldLinkNotes)
        assertNull(controller.notice)

        oldLinks = { linkedWith("Cô Sáu") }
        controller.refresh()
        oldLinks = { throw IOException("offline") }
        controller.refresh()
        assertEquals(1, controller.oldLinkNotes.size)
    }

    @Test
    fun followingAnAccountLoadsItsFamilyAndCountsUnreadAlerts() {
        api.view = { home() }
        api.alerts = { alerts(late, early) }
        seen.times[an] = millis(early)

        controller.follow(an)
        controller.follow(an)

        assertEquals(listOf(an), api.views)
        assertEquals(listOf(an), api.alertCalls)
        assertEquals("f-1", controller.view?.family?.id)
        assertEquals(1, controller.unread)
    }

    @Test
    fun signingOutClearsEverythingOnScreen() {
        api.view = { home() }
        api.alerts = { alerts(late) }
        controller.follow(an)
        controller.openInvite()
        controller.editDraft("0900000003")

        controller.follow(null)

        assertNull(controller.phone)
        assertEquals(FamilyLoad.Loading, controller.load)
        assertEquals(AlertLoad.Loading, controller.alerts)
        assertEquals(0, controller.unread)
        assertEquals(FamilyPanel.NONE, controller.panel)
        assertEquals("", controller.draft)
        controller.refresh()
        assertEquals(listOf(an), api.views)
    }

    @Test
    fun aLateAnswerOfThePreviousAccountIsIgnored() {
        val slowView = CompletableDeferred<ApiEnvelope<FamilyViewDto>>()
        val slowAlerts = CompletableDeferred<ApiEnvelope<FamilyAlertsDto>>()
        api.view = { phone ->
            if (phone == an) withContext(NonCancellable) { slowView.await() } else ApiEnvelope(true, FamilyViewDto(), null)
        }
        api.alerts = { phone ->
            if (phone == an) withContext(NonCancellable) { slowAlerts.await() } else alerts()
        }

        controller.follow(an)
        controller.follow(binh)
        slowView.complete(home())
        slowAlerts.complete(alerts(late))

        assertEquals(binh, controller.phone)
        assertNull(controller.view?.family)
        assertEquals(AlertLoad.Ready(emptyList()), controller.alerts)
        assertEquals(0, controller.unread)
    }

    @Test
    fun aFailedLoadSaysWhyAndCanBeRetried() {
        api.view = { throw IOException("offline") }
        controller.follow(an)
        assertEquals(FamilyLoad.Failed(ApiError.NETWORK), controller.load)

        api.view = { ApiEnvelope(false, null, "từ chối") }
        controller.refresh()
        assertEquals(FamilyLoad.Failed(FamilyController.LOAD_FAILED), controller.load)

        api.view = { home() }
        controller.refresh()
        assertEquals("f-1", controller.view?.family?.id)
    }

    @Test
    fun changesMadeOnAnotherDeviceShowUpByThemselves() {
        controller.follow(an)
        assertNull(controller.view?.family)

        api.view = { home() }
        api.alerts = { alerts(late) }
        controller.poll()
        assertEquals("f-1", controller.view?.family?.id)
        assertEquals(1, controller.unread)

        api.view = { throw IOException("offline") }
        controller.poll()
        assertEquals("f-1", controller.view?.family?.id)
        assertEquals(3, api.views.size)
    }

    @Test
    fun pollingNeedsAnAccountAndWaitsForTheRunningCall() {
        controller.poll()
        assertEquals(emptyList<String>(), api.views)

        val slow = CompletableDeferred<ApiEnvelope<FamilyViewDto>>()
        api.view = { slow.await() }
        controller.follow(an)
        controller.poll()
        assertEquals(1, api.views.size)
        slow.completeExceptionally(IOException("offline"))
        assertEquals(FamilyLoad.Failed(ApiError.NETWORK), controller.load)
    }

    @Test
    fun aListReadBeforeAnActionDoesNotUndoIt() {
        api.view = { home() }
        controller.follow(an)
        val old = CompletableDeferred<ApiEnvelope<FamilyViewDto>>()
        api.view = { old.await() }
        controller.poll()

        val pause = CompletableDeferred<Unit>()
        api.answer = {
            pause.await()
            ApiEnvelope(true, JsonObject(), null)
        }
        controller.leave()
        controller.poll()
        api.view = { ApiEnvelope(true, FamilyViewDto(), null) }
        pause.complete(Unit)
        old.complete(home())
        assertNull(controller.view?.family)
        assertEquals(3, api.views.size)
    }

    @Test
    fun openingTheBellMarksAlertsAsSeenAndKeepsNewOnesSeenWhileOpen() {
        api.alerts = { alerts(early) }
        controller.follow(an)
        assertEquals(1, controller.unread)

        controller.openAlerts()
        assertEquals(0, controller.unread)
        assertEquals(millis(early), seen.read(an))

        api.alerts = { alerts(late, early) }
        controller.refreshAlerts()
        assertEquals(0, controller.unread)
        assertEquals(millis(late), seen.read(an))

        controller.closeAlerts()
        api.alerts = { alerts("2026-12-28T04:00:00Z", late, early) }
        controller.refreshAlerts()
        assertEquals(1, controller.unread)
    }

    @Test
    fun aFailedAlertCallKeepsTheListThatIsAlreadyShown() {
        api.alerts = { throw IOException("offline") }
        controller.follow(an)
        assertEquals(AlertLoad.Failed, controller.alerts)

        api.alerts = { alerts(late) }
        controller.openAlerts()
        assertEquals(1, (controller.alerts as AlertLoad.Ready).alerts.size)

        api.alerts = { throw IOException("offline") }
        controller.refreshAlerts()
        assertEquals(1, (controller.alerts as AlertLoad.Ready).alerts.size)
    }

    @Test
    fun aWrongNumberIsStoppedBeforeTheServer() {
        api.view = { home() }
        controller.follow(an)
        controller.openInvite()
        controller.editDraft(binh)

        controller.invite()

        assertEquals("Người này đã ở trong gia đình.", controller.draftError)
        assertEquals(emptyList<Any>(), api.sent)
        controller.editDraft("0900000003")
        assertNull(controller.draftError)
    }

    @Test
    fun anInviteIsSentOnceThenTheListIsReadAgain() {
        val gate = CompletableDeferred<ApiEnvelope<JsonElement>>()
        api.view = { home() }
        api.answer = { gate.await() }
        controller.follow(an)
        controller.openInvite()
        controller.editDraft(" +84 900 000 003 ")

        controller.invite()
        controller.invite()
        assertTrue(controller.busy)
        gate.complete(ApiEnvelope(true, JsonObject(), null))

        assertEquals(listOf<Any>("invite" to FamilyMemberPayload(an, "0900000003")), api.sent)
        assertEquals("0900000003", controller.sentTo)
        assertEquals("", controller.draft)
        assertEquals(listOf(an, an), api.views)
        assertFalse(controller.busy)
    }

    @Test
    fun aRefusedInviteShowsTheServerReasonAndKeepsTheNumber() {
        api.answer = { throw bad(409, "Số này đang ở gia đình khác.") }
        controller.follow(an)
        controller.openInvite()
        controller.editDraft("0900000003")

        controller.invite()

        assertEquals("Số này đang ở gia đình khác.", controller.draftError)
        assertEquals("0900000003", controller.draft)
        assertNull(controller.sentTo)
        assertFalse(controller.busy)
    }

    @Test
    fun everyActionSendsTheRightRequestAndSaysWhatHappened() {
        api.view = {
            home().copy(data = home().data?.copy(invites = listOf(FamilyInviteDto("f-9", "0900000009", "Hoa", null, null, 1))))
        }
        controller.follow(an)
        val member = controller.view!!.family!!.members.last()
        val invite = controller.view!!.invites.single()
        val notices = mutableListOf<String?>()
        fun step(action: () -> Unit) {
            action()
            notices += controller.notice?.text
            assertFalse(controller.notice!!.error)
            assertFalse(controller.busy)
        }

        step { controller.mute(member, true) }
        step { controller.mute(member, false) }
        controller.ask(member)
        step { controller.remove(member) }
        assertNull(controller.asking)
        step { controller.remove(member.copy(active = false)) }
        step { controller.respond(invite, true) }
        step { controller.respond(invite, false) }
        controller.openLeave()
        step { controller.leave() }
        assertEquals(FamilyPanel.NONE, controller.panel)

        assertEquals(
            listOf<Any>(
                FamilyMutePayload(an, binh, true),
                FamilyMutePayload(an, binh, false),
                "remove" to FamilyMemberPayload(an, binh),
                "remove" to FamilyMemberPayload(an, binh),
                FamilyRespondPayload(an, "f-9", true),
                FamilyRespondPayload(an, "f-9", false),
                FamilyLeavePayload(an)
            ),
            api.sent
        )
        assertEquals(
            listOf(
                "Đã tắt thông báo từ Bình.",
                "Đã bật lại thông báo từ Bình.",
                "Đã mời Bình ra khỏi gia đình.",
                "Đã rút lời mời gửi Bình.",
                "Bạn đã vào gia đình của Hoa.",
                "Đã từ chối lời mời.",
                "Bạn đã rời gia đình."
            ),
            notices
        )
        assertEquals(8, api.views.size)
    }

    @Test
    fun aFailedActionKeepsTheQuestionOpenAndShowsAnError() {
        api.view = { home() }
        controller.follow(an)
        val member = controller.view!!.family!!.members.last()
        api.answer = { ApiEnvelope(false, null, null) }
        controller.ask(member)

        controller.remove(member)

        assertEquals(FamilyNotice("Chưa thực hiện được.", error = true), controller.notice)
        assertEquals(binh, controller.asking)
        assertEquals(1, api.views.size)
        assertFalse(controller.busy)
    }

    @Test
    fun anActionOfThePreviousAccountDoesNotTouchTheNewOne() {
        val gate = CompletableDeferred<ApiEnvelope<JsonElement>>()
        api.view = { phone -> home(phone) }
        api.answer = { gate.await() }
        controller.follow(an)
        controller.leave()
        assertTrue(controller.busy)

        controller.follow(binh)
        assertFalse(controller.busy)
        gate.complete(ApiEnvelope(true, JsonObject(), null))

        assertNull(controller.notice)
        assertEquals(listOf(an, binh), api.views)
        assertEquals(binh, controller.phone)
    }
}
