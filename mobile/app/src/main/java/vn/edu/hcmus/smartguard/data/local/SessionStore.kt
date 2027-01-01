package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.StateFlow
import vn.edu.hcmus.smartguard.data.remote.AuthApi
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AccountPhone
import vn.edu.hcmus.smartguard.domain.Session
import vn.edu.hcmus.smartguard.domain.SessionKeeper
import vn.edu.hcmus.smartguard.domain.SessionRefresher
import vn.edu.hcmus.smartguard.domain.SessionStorage

object SessionStore {
    private const val FILE = "smartguard_session"
    private const val KEY_SESSION = "session_json"
    private const val KEY_EXPIRED_NOTICE = "expired_notice_pending"

    private val refreshScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Volatile
    private var prefs: SharedPreferences? = null

    private val storage = object : SessionStorage {
        override fun read(): String? = prefs?.getString(KEY_SESSION, null)

        override fun write(raw: String) {
            prefs?.edit()?.putString(KEY_SESSION, raw)?.putBoolean(KEY_EXPIRED_NOTICE, false)?.apply()
        }

        override fun remove() {
            val wasExpired = prefs?.getString(KEY_SESSION, null)?.let { Session.looksExpired(it) } == true
            prefs?.edit()?.remove(KEY_SESSION)?.putBoolean(KEY_EXPIRED_NOTICE, wasExpired)?.apply()
        }
    }

    private val keeper = SessionKeeper(storage)
    private val refresher by lazy {
        SessionRefresher(keeper, SmartGuardNetwork.accountService(AuthApi::class.java))
    }

    val session: StateFlow<Session?> = keeper.session
    val expiredNotice: StateFlow<String?> = keeper.expiredNotice

    fun install(context: Context) {
        prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        val hadExpiredFlag = prefs?.getBoolean(KEY_EXPIRED_NOTICE, false) == true
        val loaded = keeper.load()
        if (loaded == null && hadExpiredFlag) keeper.markExpiredNotice()
        SmartGuardNetwork.accountToken = keeper::currentToken
        SmartGuardNetwork.onTokenRejected = keeper::onTokenRejected
        SmartGuardNetwork.accountPhone = { AccountPhone.of(session.value) }
    }

    fun save(session: Session) = keeper.save(session)

    fun clear() {
        prefs?.edit()?.putBoolean(KEY_EXPIRED_NOTICE, false)?.apply()
        keeper.clear()
    }

    fun dismissExpiredNotice() {
        prefs?.edit()?.putBoolean(KEY_EXPIRED_NOTICE, false)?.apply()
        keeper.dismissExpiredNotice()
    }

    fun refreshIfDue() {
        if (prefs == null) return
        refresher.triggerAsync(refreshScope)
    }

    internal fun pruneExpired() = keeper.pruneExpired()
}
