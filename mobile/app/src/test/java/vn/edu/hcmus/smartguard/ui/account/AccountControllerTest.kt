package vn.edu.hcmus.smartguard.ui.account

import java.io.IOException
import java.net.SocketTimeoutException
import java.util.Collections
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.AuthApi
import vn.edu.hcmus.smartguard.data.remote.AuthUserDto
import vn.edu.hcmus.smartguard.data.remote.LoginDataDto
import vn.edu.hcmus.smartguard.data.remote.LoginPayload
import vn.edu.hcmus.smartguard.data.remote.RegisterDataDto
import vn.edu.hcmus.smartguard.data.remote.RegisterPayload
import vn.edu.hcmus.smartguard.domain.AccountField
import vn.edu.hcmus.smartguard.domain.AccountMode
import vn.edu.hcmus.smartguard.domain.Session

class AccountControllerTest {
    private val now = 1_800_000_000_000L
    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Unconfined + CoroutineExceptionHandler { _, error -> uncaught += error }
    )

    private class FakeAuthApi(
        var onLogin: suspend (LoginPayload) -> ApiEnvelope<LoginDataDto> = { error("unexpected login") },
        var onRegister: suspend (RegisterPayload) -> ApiEnvelope<RegisterDataDto> = { error("unexpected register") }
    ) : AuthApi {
        val loginCalls = mutableListOf<LoginPayload>()
        val registerCalls = mutableListOf<RegisterPayload>()

        override suspend fun login(body: LoginPayload): ApiEnvelope<LoginDataDto> {
            loginCalls += body
            return onLogin(body)
        }

        override suspend fun register(body: RegisterPayload): ApiEnvelope<RegisterDataDto> {
            registerCalls += body
            return onRegister(body)
        }

        override suspend fun refresh(): ApiEnvelope<LoginDataDto> = error("unexpected refresh")
    }

    private fun validLoginEnvelope(
        token: String = "jwt-1",
        phone: String = "0912345678",
        role: String = "user"
    ) = ApiEnvelope(
        success = true,
        data = LoginDataDto(
            access_token = token,
            token_type = "bearer",
            expires_in = 3600.0,
            user = AuthUserDto(
                user_id = "u-1",
                full_name = "Nguyễn Văn A",
                phone = phone,
                role = role
            )
        ),
        message = "Đăng nhập thành công"
    )

    private fun validRegisterEnvelope(phone: String = "0912345678") = ApiEnvelope(
        success = true,
        data = RegisterDataDto(
            user_id = "u-1",
            full_name = "Nguyễn Văn A",
            phone = phone,
            role = "user"
        ),
        message = "Đăng ký tài khoản thành công"
    )

    private fun httpError(code: Int, detailMessage: String): HttpException {
        val body = """{"detail":{"code":"ERR","message":"$detailMessage"}}"""
            .toResponseBody("application/json".toMediaType())
        return HttpException(Response.error<Any>(code, body))
    }

    @After
    fun cleanUp() {
        scope.cancel()
        assertEquals(emptyList<Throwable>(), uncaught.toList())
    }

    @Test
    fun loginNormalizesPhoneSavesSessionNotifiesAndClearsPassword() {
        val saved = mutableListOf<Session>()
        val signedIn = mutableListOf<String>()
        val api = FakeAuthApi(onLogin = { validLoginEnvelope() })
        val controller = AccountController(scope, api, save = { saved += it }, onSignedIn = { signedIn += it }, now = { now })

        controller.editPhone("+84 912 345 678")
        controller.editPassword("secret123")
        controller.toggleRevealPassword()
        controller.submit()

        assertEquals(listOf(LoginPayload("0912345678", "secret123")), api.loginCalls)
        assertEquals(1, saved.size)
        assertEquals("jwt-1", saved.single().token)
        assertEquals(now + 3_600_000L, saved.single().expiresAt)
        assertEquals(listOf("0912345678"), signedIn)
        assertFalse(controller.busy)
        assertEquals("", controller.password)
        assertEquals("", controller.confirm)
        assertFalse(controller.revealPassword)
        assertNull(controller.failure)
    }

    @Test
    fun wrongPassword401ShowsServerMessage() {
        val saved = mutableListOf<Session>()
        val signedIn = mutableListOf<String>()
        val api = FakeAuthApi(onLogin = { throw httpError(401, "Số điện thoại hoặc mật khẩu không chính xác") })
        val controller = AccountController(scope, api, save = { saved += it }, onSignedIn = { signedIn += it }, now = { now })

        controller.editPhone("0912345678")
        controller.editPassword("wrongpw")
        controller.submit()

        assertEquals("Số điện thoại hoặc mật khẩu không chính xác", controller.failure)
        assertEquals(emptyList<Session>(), saved)
        assertEquals(emptyList<String>(), signedIn)
        assertFalse(controller.busy)
    }

    @Test
    fun registerWithExistingPhoneShowsServerMessageAndStaysInRegisterMode() {
        val api = FakeAuthApi(onRegister = { throw httpError(400, "Số điện thoại đã được đăng ký") })
        val controller = AccountController(scope, api, save = {}, now = { now })

        controller.selectMode(AccountMode.REGISTER)
        controller.editFullName("Nguyễn Văn A")
        controller.editPhone("0912345678")
        controller.editPassword("abcdef")
        controller.editConfirm("abcdef")
        controller.submit()

        assertEquals(AccountMode.REGISTER, controller.mode)
        assertEquals("Số điện thoại đã được đăng ký", controller.failure)
        assertEquals(emptyList<LoginPayload>(), api.loginCalls)
        assertFalse(controller.busy)
    }

    @Test
    fun registerSuccessThenAutoLoginSuccessSavesSession() {
        val saved = mutableListOf<Session>()
        val signedIn = mutableListOf<String>()
        val api = FakeAuthApi(
            onRegister = { validRegisterEnvelope() },
            onLogin = { validLoginEnvelope() }
        )
        val controller = AccountController(scope, api, save = { saved += it }, onSignedIn = { signedIn += it }, now = { now })

        controller.selectMode(AccountMode.REGISTER)
        controller.editFullName("  Nguyễn Văn A  ")
        controller.editPhone("+84 912 345 678")
        controller.editEmail("   ")
        controller.editPassword("abcdef")
        controller.editConfirm("abcdef")
        controller.submit()

        assertEquals(
            listOf(RegisterPayload("Nguyễn Văn A", "0912345678", null, "abcdef", "user")),
            api.registerCalls
        )
        assertEquals(listOf(LoginPayload("0912345678", "abcdef")), api.loginCalls)
        assertEquals(1, saved.size)
        assertEquals(listOf("0912345678"), signedIn)
        assertEquals("", controller.password)
        assertEquals("", controller.confirm)
        assertFalse(controller.busy)
    }

    @Test
    fun registerSuccessButAutoLoginFailsSwitchesToLoginKeepsPhoneAndClearsPassword() {
        val saved = mutableListOf<Session>()
        val api = FakeAuthApi(
            onRegister = { validRegisterEnvelope() },
            onLogin = { throw IOException("network down") }
        )
        val controller = AccountController(scope, api, save = { saved += it }, now = { now })

        controller.selectMode(AccountMode.REGISTER)
        controller.editFullName("Nguyễn Văn A")
        controller.editPhone("0912 345 678")
        controller.editEmail("a@example.com")
        controller.editPassword("abcdef")
        controller.editConfirm("abcdef")
        controller.submit()

        assertEquals(AccountMode.LOGIN, controller.mode)
        assertEquals(AccountController.REGISTERED_LOGIN_NOTICE, controller.notice)
        assertNull(controller.failure)
        assertEquals("0912 345 678", controller.phone)
        assertEquals("", controller.fullName)
        assertEquals("", controller.email)
        assertEquals("", controller.password)
        assertEquals("", controller.confirm)
        assertEquals(emptyList<Session>(), saved)
        assertFalse(controller.busy)
    }

    @Test
    fun registerSuccessButAutoLoginMissingTokenSwitchesToLogin() {
        val api = FakeAuthApi(
            onRegister = { validRegisterEnvelope() },
            onLogin = { ApiEnvelope(true, LoginDataDto(access_token = null, expires_in = 3600.0, user = null), null) }
        )
        val controller = AccountController(scope, api, save = {}, now = { now })

        controller.selectMode(AccountMode.REGISTER)
        controller.editFullName("Nguyễn Văn A")
        controller.editPhone("0912345678")
        controller.editPassword("abcdef")
        controller.editConfirm("abcdef")
        controller.submit()

        assertEquals(AccountMode.LOGIN, controller.mode)
        assertEquals(AccountController.REGISTERED_LOGIN_NOTICE, controller.notice)
        assertEquals("0912345678", controller.phone)
        assertEquals("", controller.password)
        assertNull(controller.failure)
    }

    @Test
    fun doubleSubmitSendsOnlyOneRequestEvenBeforeDispatch() {
        val queue = ArrayDeque<Runnable>()
        val queuedDispatcher = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) {
                queue += block
            }
        }
        val queuedScope = CoroutineScope(SupervisorJob() + queuedDispatcher)
        val deferred = CompletableDeferred<ApiEnvelope<LoginDataDto>>()
        val api = FakeAuthApi(onLogin = { deferred.await() })
        val controller = AccountController(queuedScope, api, save = {}, now = { now })

        controller.editPhone("0912345678")
        controller.editPassword("abcdef")
        repeat(4) { controller.submit() }

        assertTrue(controller.busy)
        while (queue.isNotEmpty()) queue.removeFirst().run()
        controller.submit()
        assertEquals(1, api.loginCalls.size)

        deferred.complete(validLoginEnvelope())
        while (queue.isNotEmpty()) queue.removeFirst().run()
        assertFalse(controller.busy)
        queuedScope.cancel()
    }

    @Test
    fun missingAccessTokenReportsIncompleteDataAndDoesNotSave() {
        val saved = mutableListOf<Session>()
        val signedIn = mutableListOf<String>()
        val api = FakeAuthApi(
            onLogin = {
                ApiEnvelope(
                    success = true,
                    data = LoginDataDto(
                        access_token = null,
                        expires_in = 3600.0,
                        user = AuthUserDto("u-1", "Nguyễn Văn A", "0912345678", null, "user")
                    ),
                    message = null
                )
            }
        )
        val controller = AccountController(scope, api, save = { saved += it }, onSignedIn = { signedIn += it }, now = { now })

        controller.editPhone("0912345678")
        controller.editPassword("abcdef")
        controller.submit()

        assertEquals(AccountController.INCOMPLETE_LOGIN, controller.failure)
        assertEquals(emptyList<Session>(), saved)
        assertEquals(emptyList<String>(), signedIn)
        assertFalse(controller.busy)
    }

    @Test
    fun validationFailurePreventsNetworkCallAndEditingClearsFieldError() {
        val api = FakeAuthApi()
        val controller = AccountController(scope, api, save = {}, now = { now })

        controller.editPhone("123")
        controller.submit()

        assertEquals(setOf(AccountField.PHONE, AccountField.PASSWORD), controller.errors.keys)
        assertEquals(emptyList<LoginPayload>(), api.loginCalls)

        controller.editPhone("0912345678")
        assertEquals(setOf(AccountField.PASSWORD), controller.errors.keys)
    }

    @Test
    fun networkTimeoutAndServerErrorsShowApiErrorMessages() {
        val cases = listOf(
            IOException("offline") to ApiError.NETWORK,
            SocketTimeoutException("slow") to ApiError.TIMEOUT,
            httpError(500, "Traceback") to ApiError.SERVER
        )
        for ((error, expected) in cases) {
            val api = FakeAuthApi(onLogin = { throw error })
            val controller = AccountController(scope, api, save = {}, now = { now })
            controller.editPhone("0912345678")
            controller.editPassword("abcdef")
            controller.submit()
            assertEquals(expected, controller.failure)
            assertFalse(controller.busy)
        }
    }

    @Test
    fun clearSensitiveWipesPasswordsAndPreventsStaleRequestFromOverwritingNewerOne() {
        val saved = mutableListOf<Session>()
        val firstCall = CompletableDeferred<ApiEnvelope<LoginDataDto>>()
        val secondCall = CompletableDeferred<ApiEnvelope<LoginDataDto>>()
        var callCount = 0
        val api = FakeAuthApi(
            onLogin = {
                callCount++
                if (callCount == 1) firstCall.await() else secondCall.await()
            }
        )
        val controller = AccountController(scope, api, save = { saved += it }, now = { now })

        controller.editPhone("0912345678")
        controller.editPassword("old-secret")
        controller.toggleRevealPassword()
        controller.submit()
        assertTrue(controller.busy)

        controller.clearSensitive()
        assertFalse(controller.busy)
        assertEquals("", controller.password)
        assertEquals("", controller.confirm)
        assertFalse(controller.revealPassword)

        controller.editPhone("0988777666")
        controller.editPassword("new-secret")
        controller.submit()
        assertTrue(controller.busy)

        firstCall.complete(validLoginEnvelope(token = "stale-token", phone = "0912345678"))
        assertEquals(emptyList<Session>(), saved)
        assertTrue(controller.busy)

        secondCall.complete(validLoginEnvelope(token = "fresh-token", phone = "0988777666"))
        assertEquals(1, saved.size)
        assertEquals("fresh-token", saved.single().token)
        assertFalse(controller.busy)
    }

    @Test
    fun cancellationIsNotSwallowedAsFailure() {
        val api = FakeAuthApi(onLogin = { throw CancellationException("cancelled") })
        val controller = AccountController(scope, api, save = {}, now = { now })

        controller.editPhone("0912345678")
        controller.editPassword("abcdef")
        controller.submit()

        assertNull(controller.failure)
        assertFalse(controller.busy)
    }

    @Test
    fun selectModeClearsErrorsAndMessagesAndIsIgnoredWhileBusy() {
        val deferred = CompletableDeferred<ApiEnvelope<LoginDataDto>>()
        val api = FakeAuthApi(onLogin = { deferred.await() })
        val controller = AccountController(scope, api, save = {}, now = { now })

        controller.submit()
        assertTrue(controller.errors.isNotEmpty())
        controller.selectMode(AccountMode.REGISTER)
        assertEquals(AccountMode.REGISTER, controller.mode)
        assertTrue(controller.errors.isEmpty())

        controller.selectMode(AccountMode.LOGIN)
        controller.editPhone("0912345678")
        controller.editPassword("abcdef")
        controller.submit()
        assertTrue(controller.busy)

        controller.selectMode(AccountMode.REGISTER)
        assertEquals(AccountMode.LOGIN, controller.mode)

        deferred.cancel()
    }
}
