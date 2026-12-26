package vn.edu.hcmus.smartguard.domain

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.math.BigDecimal
import java.util.Locale
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import vn.edu.hcmus.smartguard.data.remote.LoginDataDto

enum class UserRole(val wire: String, val label: String) {
    USER("user", "Người dùng"),
    GUARDIAN("guardian", "Người bảo hộ"),
    ADMIN("admin", "Quản trị viên");

    companion object {
        fun fromWire(value: String?): UserRole? = entries.firstOrNull { it.wire == value }
    }
}

data class SessionUser(
    val userId: String,
    val fullName: String,
    val phone: String,
    val email: String?,
    val role: UserRole
) {
    val isGoogleAccount: Boolean
        get() = phone.trim().startsWith("gg_")

    val identifier: String
        get() = formatAccountIdentifier(phone, email)

    val displayName: String
        get() = fullName.trim().ifEmpty { identifier }

    val initials: String
        get() = initialsOf(fullName)

    override fun toString(): String = "SessionUser(userId=$userId, role=${role.wire})"
}

data class Session(
    val token: String,
    val user: SessionUser,
    val expiresAt: Long
) {
    val isAdmin: Boolean
        get() = user.role == UserRole.ADMIN

    fun isExpired(now: Long = System.currentTimeMillis()): Boolean = expiresAt <= now

    fun toJson(): String {
        val userObject = JsonObject().apply {
            addProperty("user_id", user.userId)
            addProperty("full_name", user.fullName)
            addProperty("phone", user.phone)
            user.email?.takeIf { it.isNotBlank() }?.let { addProperty("email", it) }
            addProperty("role", user.role.wire)
        }
        val root = JsonObject().apply {
            addProperty("token", token)
            add("user", userObject)
            addProperty("expiresAt", expiresAt)
        }
        return root.toString()
    }

    override fun toString(): String =
        "Session(userId=${user.userId}, role=${user.role.wire}, expiresAt=$expiresAt)"

    companion object {
        private val MIN_LONG = BigDecimal.valueOf(Long.MIN_VALUE)
        private val MAX_LONG = BigDecimal.valueOf(Long.MAX_VALUE)

        fun parse(raw: String?, now: Long = System.currentTimeMillis()): Session? {
            if (raw.isNullOrBlank()) return null
            val root = runCatching { JsonParser.parseString(raw) }.getOrNull()
                ?.takeIf { it.isJsonObject }?.asJsonObject ?: return null
            val token = root.nonBlankString("token") ?: return null
            val expiresAt = root.finiteLong("expiresAt") ?: return null
            if (expiresAt <= now) return null
            val userObject = root.get("user")?.takeIf { it.isJsonObject }?.asJsonObject ?: return null
            val user = parseUser(userObject) ?: return null
            return Session(token = token, user = user, expiresAt = expiresAt)
        }

        fun fromLogin(data: LoginDataDto?, now: Long = System.currentTimeMillis()): Session? {
            if (data == null) return null
            val token = data.access_token?.takeIf { it.isNotBlank() } ?: return null
            val ttl = data.expires_in ?: return null
            if (!ttl.isFinite() || ttl <= 0.0) return null
            val userDto = data.user ?: return null
            val userId = userDto.user_id?.takeIf { it.isNotBlank() } ?: return null
            val phone = userDto.phone?.takeIf { it.isNotBlank() } ?: return null
            val fullName = userDto.full_name ?: return null
            val role = UserRole.fromWire(userDto.role) ?: return null
            val email = userDto.email?.takeIf { it.isNotBlank() }
            val durationMs = ttl * 1000.0
            if (!durationMs.isFinite() || durationMs >= (Long.MAX_VALUE - now).toDouble()) return null
            val expiresAt = now + durationMs.toLong()
            if (expiresAt <= now) return null
            return Session(
                token = token,
                user = SessionUser(userId = userId, fullName = fullName, phone = phone, email = email, role = role),
                expiresAt = expiresAt
            )
        }

        private fun parseUser(obj: JsonObject): SessionUser? {
            val userId = obj.nonBlankString("user_id") ?: return null
            val phone = obj.nonBlankString("phone") ?: return null
            val fullName = obj.exactString("full_name") ?: return null
            val role = UserRole.fromWire(obj.nonBlankString("role")) ?: return null
            val email = obj.nonBlankString("email")
            return SessionUser(userId = userId, fullName = fullName, phone = phone, email = email, role = role)
        }

        private fun JsonObject.exactString(key: String): String? {
            val element = get(key) ?: return null
            if (!element.isJsonPrimitive || !element.asJsonPrimitive.isString) return null
            return element.asString
        }

        private fun JsonObject.nonBlankString(key: String): String? =
            exactString(key)?.takeIf { it.isNotBlank() }

        private fun JsonObject.finiteLong(key: String): Long? {
            val element = get(key) ?: return null
            if (!element.isJsonPrimitive || !element.asJsonPrimitive.isNumber) return null
            val doubleValue = runCatching { element.asDouble }.getOrNull() ?: return null
            if (!doubleValue.isFinite()) return null
            val decimal = runCatching { element.asBigDecimal }.getOrNull() ?: return null
            if (decimal < MIN_LONG || decimal > MAX_LONG) return null
            return decimal.toLong()
        }
    }
}

private val VI_LOCALE = Locale("vi", "VN")
private val WHITESPACE = Regex("\\s+")

fun initialsOf(name: String): String {
    val words = name.trim().split(WHITESPACE).filter { it.isNotEmpty() }
    if (words.isEmpty()) return ""
    val first = firstCodePoint(words.first())
    val last = if (words.size > 1) firstCodePoint(words.last()) else ""
    return (first + last).uppercase(VI_LOCALE)
}

private fun firstCodePoint(word: String): String = String(Character.toChars(word.codePointAt(0)))

fun formatAccountIdentifier(phone: String, email: String? = null): String {
    val cleanPhone = phone.trim()
    val cleanEmail = email?.trim()?.takeIf { it.isNotEmpty() }
    if (cleanPhone.isEmpty()) return cleanEmail.orEmpty()
    if (cleanPhone.startsWith("gg_")) return cleanEmail ?: "Tài khoản Google"
    return PhoneFormat.format(cleanPhone)
}

interface SessionStorage {
    fun read(): String?
    fun write(raw: String)
    fun remove()
}

class SessionKeeper(
    private val storage: SessionStorage,
    private val now: () -> Long = System::currentTimeMillis
) {
    private val lock = Any()
    private val _session = MutableStateFlow<Session?>(null)
    val session: StateFlow<Session?> = _session.asStateFlow()

    fun load(): Session? = synchronized(lock) {
        val raw = storage.read()
        val parsed = Session.parse(raw, now())
        if (raw != null && parsed == null) storage.remove()
        _session.value = parsed
        parsed
    }

    fun save(session: Session) = synchronized(lock) {
        if (session.isExpired(now())) {
            _session.value = null
            storage.remove()
            return
        }
        storage.write(session.toJson())
        _session.value = session
    }

    fun clear() = synchronized(lock) {
        _session.value = null
        storage.remove()
    }

    fun currentToken(): String? = synchronized(lock) {
        val current = _session.value ?: return null
        if (current.isExpired(now())) {
            _session.value = null
            storage.remove()
            return null
        }
        current.token
    }

    fun onTokenRejected(rejectedToken: String) = synchronized(lock) {
        val current = _session.value ?: return
        if (current.token == rejectedToken) {
            _session.value = null
            storage.remove()
        }
    }

    fun pruneExpired() = synchronized(lock) {
        val current = _session.value ?: return
        if (current.isExpired(now())) {
            _session.value = null
            storage.remove()
        }
    }
}
