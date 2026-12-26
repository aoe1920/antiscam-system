package vn.edu.hcmus.smartguard.ui.account

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.AuthApi
import vn.edu.hcmus.smartguard.data.remote.LoginPayload
import vn.edu.hcmus.smartguard.data.remote.RegisterPayload
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AccountField
import vn.edu.hcmus.smartguard.domain.AccountForm
import vn.edu.hcmus.smartguard.domain.AccountMode
import vn.edu.hcmus.smartguard.domain.LoginDraft
import vn.edu.hcmus.smartguard.domain.RegisterDraft
import vn.edu.hcmus.smartguard.domain.Session
import vn.edu.hcmus.smartguard.util.runSuspendCatching

@Stable
class AccountController(
    private val scope: CoroutineScope,
    private val api: AuthApi = SmartGuardNetwork.openService(AuthApi::class.java),
    private val save: (Session) -> Unit = SessionStore::save,
    private val onSignedIn: (phone: String) -> Unit = {},
    private val now: () -> Long = System::currentTimeMillis
) {
    private var requestId = 0L
    private var activeJob: Job? = null

    var mode by mutableStateOf(AccountMode.LOGIN)
        private set
    var fullName by mutableStateOf("")
        private set
    var phone by mutableStateOf("")
        private set
    var email by mutableStateOf("")
        private set
    var password by mutableStateOf("")
        private set
    var confirm by mutableStateOf("")
        private set
    var revealPassword by mutableStateOf(false)
        private set
    var errors by mutableStateOf<Map<AccountField, String>>(emptyMap())
        private set
    var busy by mutableStateOf(false)
        private set
    var failure by mutableStateOf<String?>(null)
        private set
    var notice by mutableStateOf<String?>(null)
        private set

    fun selectMode(next: AccountMode) {
        if (busy || next == mode) return
        mode = next
        errors = emptyMap()
        failure = null
        notice = null
    }

    fun editFullName(value: String) {
        if (busy) return
        fullName = value
        clearError(AccountField.FULL_NAME)
    }

    fun editPhone(value: String) {
        if (busy) return
        phone = value
        clearError(AccountField.PHONE)
    }

    fun editEmail(value: String) {
        if (busy) return
        email = value
        clearError(AccountField.EMAIL)
    }

    fun editPassword(value: String) {
        if (busy) return
        password = value
        clearError(AccountField.PASSWORD)
    }

    fun editConfirm(value: String) {
        if (busy) return
        confirm = value
        clearError(AccountField.CONFIRM)
    }

    fun toggleRevealPassword() {
        if (busy) return
        revealPassword = !revealPassword
    }

    fun clearSensitive() {
        requestId++
        activeJob?.cancel()
        activeJob = null
        busy = false
        password = ""
        confirm = ""
        revealPassword = false
        errors = emptyMap()
        failure = null
        notice = null
    }

    fun submit() {
        if (busy) return
        val currentMode = mode
        val validation = when (currentMode) {
            AccountMode.LOGIN -> AccountForm.validateLogin(LoginDraft(phone = phone, password = password))
            AccountMode.REGISTER -> AccountForm.validateRegister(
                RegisterDraft(
                    fullName = fullName,
                    phone = phone,
                    email = email,
                    password = password,
                    confirm = confirm
                )
            )
        }
        if (validation.isNotEmpty()) {
            errors = validation
            return
        }
        val rawPhone = phone
        val normalizedPhone = AccountForm.normalizePhone(rawPhone)
        val trimmedName = fullName.trim()
        val trimmedEmail = email.trim().takeIf { it.isNotEmpty() }
        val submittedPassword = password

        errors = emptyMap()
        failure = null
        notice = null
        busy = true
        val myId = ++requestId
        activeJob = scope.launch {
            val signedInPhone: String
            try {
                if (currentMode == AccountMode.REGISTER) {
                    val registerResult = runSuspendCatching {
                        api.register(
                            RegisterPayload(
                                full_name = trimmedName,
                                phone = normalizedPhone,
                                email = trimmedEmail,
                                password = submittedPassword,
                                role = "user"
                            )
                        )
                    }
                    if (myId != requestId) return@launch
                    val registerEnvelope = registerResult.getOrElse { error ->
                        failure = ApiError.message(error, REGISTER_FALLBACK)
                        return@launch
                    }
                    if (!registerEnvelope.success) {
                        failure = registerEnvelope.message?.trim()?.takeIf { it.isNotEmpty() } ?: REGISTER_FALLBACK
                        return@launch
                    }
                }
                val loginResult = runSuspendCatching {
                    api.login(LoginPayload(phone = normalizedPhone, password = submittedPassword))
                }
                if (myId != requestId) return@launch
                val loginEnvelope = loginResult.getOrElse { error ->
                    if (currentMode == AccountMode.REGISTER) {
                        switchToLoginAfterRegister(rawPhone)
                    } else {
                        failure = ApiError.message(error, LOGIN_FALLBACK)
                    }
                    return@launch
                }
                val session = Session.fromLogin(loginEnvelope.data, now())
                if (session == null) {
                    if (currentMode == AccountMode.REGISTER) {
                        switchToLoginAfterRegister(rawPhone)
                    } else {
                        failure = INCOMPLETE_LOGIN
                    }
                    return@launch
                }
                save(session)
                resetAfterSignIn()
                signedInPhone = session.user.phone
            } finally {
                if (myId == requestId) {
                    busy = false
                    activeJob = null
                }
            }
            onSignedIn(signedInPhone)
        }
    }

    private fun switchToLoginAfterRegister(keptPhone: String) {
        mode = AccountMode.LOGIN
        fullName = ""
        phone = keptPhone
        email = ""
        password = ""
        confirm = ""
        revealPassword = false
        errors = emptyMap()
        failure = null
        notice = REGISTERED_LOGIN_NOTICE
    }

    private fun resetAfterSignIn() {
        fullName = ""
        phone = ""
        email = ""
        password = ""
        confirm = ""
        revealPassword = false
        errors = emptyMap()
        failure = null
        notice = null
    }

    private fun clearError(field: AccountField) {
        if (field in errors) errors = errors - field
    }

    companion object {
        const val LOGIN_FALLBACK = "Đăng nhập không thành công. Thử lại sau ít phút."
        const val REGISTER_FALLBACK = "Đăng ký không thành công. Thử lại sau ít phút."
        const val INCOMPLETE_LOGIN = "Máy chủ trả dữ liệu đăng nhập không đầy đủ. Thử lại sau ít phút."
        const val REGISTERED_LOGIN_NOTICE = "Đã tạo tài khoản. Hãy đăng nhập để tiếp tục."
    }
}
