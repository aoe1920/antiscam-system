package vn.edu.hcmus.smartguard.data.local

import android.content.Context
import com.google.gson.Gson
import java.io.File
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import vn.edu.hcmus.smartguard.data.remote.OfflineListDto
import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.AccountNumber
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskPolicy

data class OfflineListSnapshot(
    val etag: String? = null,
    val updatedAtMs: Long = 0L,
    val prefix: String = LocalOfflineBlacklist.EXPECTED_PREFIX,
    val phones: List<String> = emptyList(),
    val accounts: List<String> = emptyList()
)

object LocalOfflineBlacklist {
    const val EXPECTED_PREFIX = "smartguard-offline-v1"
    private const val FILE_NAME = "offline_blacklist.json"
    private val gson = Gson()
    private val CLEAN_SEP = Regex("[\\s.\\-()]")

    @Volatile
    private var phoneHashes: Set<String> = emptySet()

    @Volatile
    private var accountHashes: Set<String> = emptySet()

    @Volatile
    private var etag: String? = null

    @Volatile
    private var updatedAtMs: Long = 0L

    @Volatile
    private var legacyNumbers: Set<String> = emptySet()

    private var storeFile: File? = null

    fun install(context: Context) {
        val file = File(context.applicationContext.filesDir, FILE_NAME)
        storeFile = file
        if (file.isFile) {
            runCatching {
                val snap = gson.fromJson(file.readText(Charsets.UTF_8), OfflineListSnapshot::class.java)
                if (snap != null && snap.prefix == EXPECTED_PREFIX) {
                    phoneHashes = snap.phones.toHashSet()
                    accountHashes = snap.accounts.toHashSet()
                    etag = snap.etag
                    updatedAtMs = snap.updatedAtMs
                }
            }
        }
    }

    fun currentEtag(): String? = etag
    fun currentUpdatedAtMs(): Long = updatedAtMs

    fun setNumbers(values: Collection<String>) {
        legacyNumbers = values.map { PhoneValidator.normalize(it) }.filter { it.isNotEmpty() }.toSet()
        phoneHashes = legacyNumbers.map { hashPhone(it) }.toHashSet()
    }

    fun replaceFromServer(dto: OfflineListDto, newEtag: String?, nowMs: Long = System.currentTimeMillis()): Boolean {
        if (dto.prefix != EXPECTED_PREFIX) return false
        val newPhones = dto.phones.orEmpty().map { it.trim().lowercase(Locale.ROOT) }.filter { it.length == 64 }.toHashSet()
        val newAccounts = dto.accounts.orEmpty().map { it.trim().lowercase(Locale.ROOT) }.filter { it.length == 64 }.toHashSet()
        phoneHashes = newPhones
        accountHashes = newAccounts
        legacyNumbers = emptySet()
        etag = newEtag
        updatedAtMs = nowMs
        persistSnapshot(OfflineListSnapshot(newEtag, nowMs, EXPECTED_PREFIX, newPhones.toList(), newAccounts.toList()))
        return true
    }

    fun markUnchanged(newEtag: String?, nowMs: Long = System.currentTimeMillis()) {
        if (!newEtag.isNullOrBlank()) etag = newEtag
        updatedAtMs = nowMs
        persistSnapshot(OfflineListSnapshot(etag, nowMs, EXPECTED_PREFIX, phoneHashes.toList(), accountHashes.toList()))
    }

    fun clearForTest() {
        phoneHashes = emptySet()
        accountHashes = emptySet()
        legacyNumbers = emptySet()
        etag = null
        updatedAtMs = 0L
        storeFile = null
    }

    fun normalizePhoneForHash(raw: String): String {
        var cleaned = raw.trim().replace(CLEAN_SEP, "")
        when {
            cleaned.startsWith("+84") -> cleaned = "0" + cleaned.drop(3)
            cleaned.startsWith("0084") -> cleaned = "0" + cleaned.drop(4)
            cleaned.startsWith("84") && (cleaned.length == 11 || cleaned.length == 12) -> cleaned = "0" + cleaned.drop(2)
        }
        return cleaned
    }

    fun normalizeAccountForHash(raw: String): String =
        raw.trim().replace(Regex("[\\s.-]"), "").uppercase(Locale.ROOT)

    fun hashPhone(raw: String): String = sha256Hex("$EXPECTED_PREFIX:phone:${normalizePhoneForHash(raw)}")

    fun hashAccount(raw: String): String = sha256Hex("$EXPECTED_PREFIX:account:${normalizeAccountForHash(raw)}")

    fun checkOffline(entityValue: String): VerificationDto = checkOffline("phone_number", entityValue)

    fun checkOffline(entityType: String, entityValue: String): VerificationDto {
        val isBank = entityType == "bank_account"
        val normalized = if (isBank) {
            AccountNumber.parse(entityValue) ?: normalizeAccountForHash(entityValue)
        } else {
            PhoneValidator.normalize(entityValue)
        }
        val matched = if (isBank) {
            normalized.isNotEmpty() && hashAccount(normalized) in accountHashes
        } else {
            normalized.isNotEmpty() && (normalized in legacyNumbers || hashPhone(normalized) in phoneHashes)
        }
        val stamp = if (updatedAtMs > 0L) {
            " (cập nhật lúc ${SimpleDateFormat("HH:mm dd/MM", Locale.getDefault()).format(Date(updatedAtMs))})"
        } else {
            ""
        }
        return if (matched) {
            VerificationDto(
                entity_type = entityType,
                entity_value = normalized,
                credit_score = 10.0,
                risk_level = "CRITICAL",
                trigger_sos = true,
                graph_depth = 1,
                message = "Cảnh báo từ danh sách đen ngoại tuyến$stamp"
            )
        } else {
            VerificationDto(
                entity_type = entityType,
                entity_value = normalized,
                credit_score = 50.0,
                risk_level = RiskPolicy.LEVEL_UNVERIFIED,
                trigger_sos = false,
                graph_depth = 0,
                message = "Chưa xác thực do thiết bị đang ngoại tuyến$stamp"
            )
        }
    }

    private fun persistSnapshot(snapshot: OfflineListSnapshot) {
        val file = storeFile ?: return
        runCatching {
            val tmp = File(file.parentFile, "$FILE_NAME.tmp")
            tmp.writeText(gson.toJson(snapshot), Charsets.UTF_8)
            tmp.renameTo(file)
        }
    }

    private fun sha256Hex(value: String): String =
        MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
}
