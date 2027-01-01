package vn.edu.hcmus.smartguard.domain

import java.io.IOException
import kotlinx.coroutines.runBlocking
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.AuthApi
import vn.edu.hcmus.smartguard.data.remote.AuthUserDto
import vn.edu.hcmus.smartguard.data.remote.LoginDataDto
import vn.edu.hcmus.smartguard.data.remote.LoginPayload
import vn.edu.hcmus.smartguard.data.remote.RegisterDataDto
import vn.edu.hcmus.smartguard.data.remote.RegisterPayload

class SessionRefreshTest {
    private class MemoryStorage : SessionStorage {
        var raw: String? = null
        override fun read(): String? = raw
        override fun write(raw: String) { this.raw = raw }
        override fun remove() { raw = null }
    }

    private fun loginData(token: String, expiresInSec: Double, role: String = "user") = LoginDataDto(
        access_token = token,
        token_type = "bearer",
        expires_in = expiresInSec,
        user = AuthUserDto(user_id = "u1", full_name = "Test User", phone = "0900000111", role = role)
    )

    private fun api(block: suspend () -> ApiEnvelope<LoginDataDto>) = object : AuthApi {
        override suspend fun login(body: LoginPayload): ApiEnvelope<LoginDataDto> = error("unused")
        override suspend fun register(body: RegisterPayload): ApiEnvelope<RegisterDataDto> = error("unused")
        override suspend fun refresh(): ApiEnvelope<LoginDataDto> = block()
    }

    @Test
    fun parsesThirtyDaySessionAndRefreshesOncePerDay() = runBlocking {
        var now = 1_000_000_000L
        var calls = 0
        val storage = MemoryStorage()
        val keeper = SessionKeeper(storage, now = { now })
        val initial = Session.fromLogin(loginData("tok-1", 30.0 * 86_400.0), now)!!
        assertEquals(now + 30L * 86_400_000L, initial.expiresAt)
        keeper.save(initial)

        val refresher = SessionRefresher(keeper, api {
            calls += 1
            ApiEnvelope(true, loginData("tok-${calls + 1}", 30.0 * 86_400.0), "ok")
        }, now = { now })

        // Same day: skip
        assertEquals(SessionRefresher.RefreshOutcome.SKIPPED, refresher.refreshIfDue())
        assertEquals(0, calls)

        // After 25h: refreshes to new 30-day session
        now += 25L * 3_600_000L
        assertEquals(SessionRefresher.RefreshOutcome.REFRESHED, refresher.refreshIfDue())
        assertEquals(1, calls)
        assertEquals("tok-2", keeper.session.value?.token)

        // Immediately again on same day: skip
        assertEquals(SessionRefresher.RefreshOutcome.SKIPPED, refresher.refreshIfDue())
        assertEquals(1, calls)

        // Day 60 still alive with daily background refreshes
        now += 25L * 3_600_000L
        assertEquals(SessionRefresher.RefreshOutcome.REFRESHED, refresher.refreshIfDue())
        assertEquals(2, calls)
        assertEquals("tok-3", keeper.session.value?.token)
    }

    @Test
    fun networkFailureKeepsOldSessionAnd401SetsExpiredNotice() = runBlocking {
        var now = 1_000_000_000L
        val keeper = SessionKeeper(MemoryStorage(), now = { now })
        keeper.save(Session.fromLogin(loginData("tok-1", 30.0 * 86_400.0), now)!!)
        now += 25L * 3_600_000L

        var mode = "offline"
        val refresher = SessionRefresher(keeper, api {
            when (mode) {
                "offline" -> throw IOException("no network")
                "403" -> throw HttpException(Response.error<Any>(403, "{}".toResponseBody()))
                else -> throw HttpException(Response.error<Any>(401, "{}".toResponseBody()))
            }
        }, now = { now })

        assertEquals(SessionRefresher.RefreshOutcome.TRANSIENT_FAILURE, refresher.refreshIfDue())
        assertEquals("tok-1", keeper.session.value?.token)
        assertNull(keeper.expiredNotice.value)

        now += SessionRefresher.NETWORK_RETRY_DELAY_MS + 1
        mode = "403"
        assertEquals(SessionRefresher.RefreshOutcome.BLOCKED, refresher.refreshIfDue())
        assertEquals("tok-1", keeper.session.value?.token)
        assertEquals(SessionRefresher.RefreshOutcome.SKIPPED, refresher.refreshIfDue())

        now += Session.REFRESH_INTERVAL_MS + 1
        mode = "401"
        assertEquals(SessionRefresher.RefreshOutcome.EXPIRED, refresher.refreshIfDue())
        assertNull(keeper.session.value)
        assertEquals(Session.EXPIRED_NOTICE, keeper.expiredNotice.value)
    }

    @Test
    fun expiredSessionOnDiskReportsClearNoticeWithoutNetworkBlame() {
        var now = 1_000_000_000L
        val storage = MemoryStorage()
        val old = Session.fromLogin(loginData("tok-old", 86_400.0), now)!!
        storage.write(old.toJson())

        now += 2L * 86_400_000L
        val keeper = SessionKeeper(storage, now = { now })
        assertNull(keeper.load())
        assertNotNull(keeper.expiredNotice.value)
        assertEquals("Đăng nhập lại để người thân nhận được SOS", keeper.expiredNotice.value)
    }

    @Test
    fun adminSessionNeverAutoRefreshes() = runBlocking {
        var now = 1_000_000_000L
        var calls = 0
        val keeper = SessionKeeper(MemoryStorage(), now = { now })
        keeper.save(Session.fromLogin(loginData("tok-admin", 86_400.0, role = "admin"), now)!!)
        now += 20L * 3_600_000L
        val refresher = SessionRefresher(keeper, api { calls += 1; ApiEnvelope(true, loginData("x", 86_400.0), "ok") }, now = { now })
        assertEquals(SessionRefresher.RefreshOutcome.SKIPPED, refresher.refreshIfDue())
        assertEquals(0, calls)
    }
}
