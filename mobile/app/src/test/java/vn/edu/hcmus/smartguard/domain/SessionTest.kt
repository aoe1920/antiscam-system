package vn.edu.hcmus.smartguard.domain

import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.edu.hcmus.smartguard.data.remote.AuthUserDto
import vn.edu.hcmus.smartguard.data.remote.LoginDataDto

class SessionTest {
    private val now = 1_800_000_000_000L
    private val user = SessionUser(
        userId = "u-1",
        fullName = "Nguyễn Văn A",
        phone = "0912345678",
        email = null,
        role = UserRole.USER
    )

    private fun sampleSession(
        token: String = "tok-secret-123",
        sessionUser: SessionUser = user,
        expiresAt: Long = now + 60_000L
    ) = Session(token = token, user = sessionUser, expiresAt = expiresAt)

    private class MemoryStorage(var raw: String? = null) : SessionStorage {
        var writes = 0
        var removes = 0

        override fun read(): String? = raw

        override fun write(raw: String) {
            writes++
            this.raw = raw
        }

        override fun remove() {
            removes++
            raw = null
        }
    }

    @Test
    fun parseAndToJsonRoundTripAllRolesAndOptionalEmail() {
        val cases = listOf(
            sampleSession(),
            sampleSession(sessionUser = user.copy(email = "a@example.com", role = UserRole.GUARDIAN)),
            sampleSession(sessionUser = user.copy(fullName = "", phone = "gg_abc123", email = "g@gmail.com", role = UserRole.ADMIN))
        )
        for (expected in cases) {
            val encoded = expected.toJson()
            assertEquals(expected, Session.parse(encoded, now))
        }
    }

    @Test
    fun parseRejectsMissingBrokenAndInvalidFields() {
        val validUser = """{"user_id":"u-1","full_name":"Nguyễn Văn A","phone":"0912345678","role":"user"}"""
        val invalidPayloads = listOf(
            null,
            "",
            "   ",
            "{tok",
            "42",
            "[]",
            "null",
            """{"token":"","user":$validUser,"expiresAt":${now + 60_000}}""",
            """{"token":"   ","user":$validUser,"expiresAt":${now + 60_000}}""",
            """{"token":123,"user":$validUser,"expiresAt":${now + 60_000}}""",
            """{"token":"tok","expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":"bad","expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":{"user_id":"","full_name":"A","phone":"0912345678","role":"user"},"expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":{"user_id":"u-1","full_name":"A","phone":"","role":"user"},"expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":{"user_id":"u-1","phone":"0912345678","role":"user"},"expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":{"user_id":"u-1","full_name":123,"phone":"0912345678","role":"user"},"expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":{"user_id":"u-1","full_name":"A","phone":"0912345678","role":"root"},"expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":{"user_id":"u-1","full_name":"A","phone":"0912345678","role":"ADMIN"},"expiresAt":${now + 60_000}}""",
            """{"token":"tok","user":$validUser,"expiresAt":"${now + 60_000}"}""",
            """{"token":"tok","user":$validUser,"expiresAt":true}""",
            """{"token":"tok","user":$validUser}"""
        )
        for (raw in invalidPayloads) {
            assertNull("Expected null for: $raw", Session.parse(raw, now))
        }
    }

    @Test
    fun parseRejectsExpiredAtExactBoundary() {
        val raw = sampleSession(expiresAt = now).toJson()
        assertNotNull(Session.parse(raw, now - 1))
        assertNull(Session.parse(raw, now))
        assertNull(Session.parse(raw, now + 1))
    }

    @Test
    fun parseTreatsBlankOrNonStringEmailAsNull() {
        val blankEmail = """{"token":"tok","user":{"user_id":"u-1","full_name":"A","phone":"0912345678","email":"  ","role":"user"},"expiresAt":${now + 1000}}"""
        val numericEmail = """{"token":"tok","user":{"user_id":"u-1","full_name":"A","phone":"0912345678","email":123,"role":"user"},"expiresAt":${now + 1000}}"""
        assertNull(Session.parse(blankEmail, now)?.user?.email)
        assertNull(Session.parse(numericEmail, now)?.user?.email)
    }

    @Test
    fun fromLoginCalculatesExpiryAndValidatesFields() {
        val userDto = AuthUserDto(
            user_id = "u-1",
            full_name = "Nguyễn Văn A",
            phone = "0912345678",
            email = "a@example.com",
            role = "guardian"
        )
        val valid = LoginDataDto(access_token = "jwt-token", token_type = "bearer", expires_in = 86400.0, user = userDto)
        val parsed = Session.fromLogin(valid, now)
        assertEquals(
            Session(
                token = "jwt-token",
                user = SessionUser("u-1", "Nguyễn Văn A", "0912345678", "a@example.com", UserRole.GUARDIAN),
                expiresAt = now + 86_400_000L,
                issuedAt = now
            ),
            parsed
        )

        val invalidDtos = listOf(
            null,
            valid.copy(access_token = null),
            valid.copy(access_token = "   "),
            valid.copy(expires_in = null),
            valid.copy(expires_in = 0.0),
            valid.copy(expires_in = -5.0),
            valid.copy(expires_in = Double.NaN),
            valid.copy(expires_in = Double.POSITIVE_INFINITY),
            valid.copy(expires_in = 1e20),
            valid.copy(user = null),
            valid.copy(user = userDto.copy(user_id = null)),
            valid.copy(user = userDto.copy(phone = "")),
            valid.copy(user = userDto.copy(full_name = null)),
            valid.copy(user = userDto.copy(role = "superadmin"))
        )
        for (dto in invalidDtos) {
            assertNull("Expected null for: $dto", Session.fromLogin(dto, now))
        }
    }

    @Test
    fun toStringNeverLeaksTokenOrPhone() {
        val session = sampleSession(
            token = "eyJhbGciOiJIUzI1NiJ9.supersecret.signature",
            sessionUser = user.copy(phone = "0987654321", email = "secret@example.com")
        )
        val text = session.toString()
        assertFalse(text.contains(session.token))
        assertFalse(text.contains("0987654321"))
        assertFalse(text.contains("secret@example.com"))
        assertFalse(session.user.toString().contains("0987654321"))
        assertFalse(session.user.toString().contains("secret@example.com"))
    }

    @Test
    fun initialsAndAccountIdentifierMatchWebRules() {
        val initialCases = listOf(
            "Nguyễn Văn An" to "NA",
            "  đặng   quang tiến " to "ĐT",
            "Khang" to "K",
            "" to "",
            "   " to ""
        )
        for ((name, expected) in initialCases) {
            assertEquals(name, expected, initialsOf(name))
        }

        assertEquals("0912 345 678", formatAccountIdentifier("0912345678", "a@b.com"))
        assertEquals("user@gmail.com", formatAccountIdentifier("gg_1234567890ab", "user@gmail.com"))
        assertEquals("Tài khoản Google", formatAccountIdentifier("gg_1234567890ab", null))
        assertEquals("Tài khoản Google", formatAccountIdentifier("gg_1234567890ab", "  "))
        assertEquals("a@b.com", formatAccountIdentifier("", "a@b.com"))
        assertEquals("", formatAccountIdentifier("", null))

        val adminSession = sampleSession(sessionUser = user.copy(role = UserRole.ADMIN))
        assertTrue(adminSession.isAdmin)
        assertFalse(sampleSession().isAdmin)
    }

    @Test
    fun keeperLoadRestoresValidAndRemovesExpiredOrCorruptStorage() {
        var clock = now
        val storage = MemoryStorage(sampleSession(expiresAt = now + 10_000L).toJson())
        val keeper = SessionKeeper(storage) { clock }

        val loaded = keeper.load()
        assertEquals("tok-secret-123", loaded?.token)
        assertEquals("tok-secret-123", keeper.session.value?.token)
        assertEquals(0, storage.removes)

        clock = now + 10_000L
        assertNull(keeper.load())
        assertNull(keeper.session.value)
        assertNull(storage.raw)
        assertEquals(1, storage.removes)

        storage.raw = "{broken"
        assertNull(keeper.load())
        assertNull(storage.raw)
        assertEquals(2, storage.removes)
    }

    @Test
    fun keeperCurrentTokenReturnsNullAndClearsWhenExpired() {
        var clock = now
        val storage = MemoryStorage()
        val keeper = SessionKeeper(storage) { clock }

        assertNull(keeper.currentToken())

        keeper.save(sampleSession(token = "tok-1", expiresAt = now + 5_000L))
        assertEquals("tok-1", keeper.currentToken())
        assertNotNull(storage.raw)

        clock = now + 4_999L
        assertEquals("tok-1", keeper.currentToken())

        clock = now + 5_000L
        assertNull(keeper.currentToken())
        assertNull(keeper.session.value)
        assertNull(storage.raw)
    }

    @Test
    fun keeperRejectsAlreadyExpiredSessionOnSave() {
        val storage = MemoryStorage()
        val keeper = SessionKeeper(storage) { now }
        keeper.save(sampleSession(expiresAt = now))
        assertNull(keeper.session.value)
        assertNull(storage.raw)
    }

    @Test
    fun keeperOnTokenRejectedClearsOnlyWhenMatchingCurrentToken() {
        val storage = MemoryStorage()
        val keeper = SessionKeeper(storage) { now }

        keeper.onTokenRejected("tok-1")
        assertNull(keeper.session.value)

        keeper.save(sampleSession(token = "tok-2", expiresAt = now + 60_000L))
        keeper.onTokenRejected("tok-1")
        assertEquals("tok-2", keeper.session.value?.token)
        assertEquals("tok-2", keeper.currentToken())
        assertNotNull(storage.raw)

        keeper.onTokenRejected("tok-2")
        assertNull(keeper.session.value)
        assertNull(keeper.currentToken())
        assertNull(storage.raw)
    }

    @Test
    fun keeperPruneExpiredClearsOnlyAfterExpiry() {
        var clock = now
        val storage = MemoryStorage()
        val keeper = SessionKeeper(storage) { clock }

        keeper.save(sampleSession(token = "tok-1", expiresAt = now + 1_000L))
        keeper.pruneExpired()
        assertEquals("tok-1", keeper.session.value?.token)
        assertNotNull(storage.raw)

        clock = now + 1_000L
        keeper.pruneExpired()
        assertNull(keeper.session.value)
        assertNull(storage.raw)
    }

    @Test
    fun keeperIsSafeUnderConcurrentAccess() {
        val storage = MemoryStorage()
        val keeper = SessionKeeper(storage) { now }
        val pool = Executors.newFixedThreadPool(4)
        val latch = CountDownLatch(4)
        val errors = mutableListOf<Throwable>()

        repeat(4) { worker ->
            pool.execute {
                try {
                    repeat(200) { step ->
                        val token = "tok-$worker-$step"
                        keeper.save(sampleSession(token = token, expiresAt = now + 60_000L))
                        keeper.currentToken()
                        keeper.onTokenRejected("tok-other")
                        if (step % 5 == 0) keeper.onTokenRejected(token)
                        if (step % 7 == 0) keeper.clear()
                    }
                } catch (t: Throwable) {
                    synchronized(errors) { errors += t }
                } finally {
                    latch.countDown()
                }
            }
        }
        assertTrue(latch.await(10, TimeUnit.SECONDS))
        pool.shutdownNow()
        assertEquals(emptyList<Throwable>(), errors)
    }
}
