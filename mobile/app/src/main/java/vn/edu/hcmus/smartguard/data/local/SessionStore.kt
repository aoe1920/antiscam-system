package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.StateFlow
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.domain.AccountPhone
import vn.edu.hcmus.smartguard.domain.Session
import vn.edu.hcmus.smartguard.domain.SessionKeeper
import vn.edu.hcmus.smartguard.domain.SessionStorage

object SessionStore {
    private const val FILE = "smartguard_session"
    private const val KEY_SESSION = "session_json"

    @Volatile
    private var prefs: SharedPreferences? = null

    private val storage = object : SessionStorage {
        override fun read(): String? = prefs?.getString(KEY_SESSION, null)

        override fun write(raw: String) {
            prefs?.edit()?.putString(KEY_SESSION, raw)?.apply()
        }

        override fun remove() {
            prefs?.edit()?.remove(KEY_SESSION)?.apply()
        }
    }

    private val keeper = SessionKeeper(storage)

    val session: StateFlow<Session?> = keeper.session

    fun install(context: Context) {
        prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        keeper.load()
        SmartGuardNetwork.accountToken = keeper::currentToken
        SmartGuardNetwork.onTokenRejected = keeper::onTokenRejected
        SmartGuardNetwork.accountPhone = { AccountPhone.of(session.value) }
    }

    fun save(session: Session) = keeper.save(session)

    fun clear() = keeper.clear()

    internal fun pruneExpired() = keeper.pruneExpired()
}
