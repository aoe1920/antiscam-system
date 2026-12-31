package vn.edu.hcmus.smartguard.domain

import com.google.gson.Gson
import com.google.gson.reflect.TypeToken

data class PendingUnregister(
    val userPhone: String,
    val fcmToken: String,
    val authToken: String
)

interface UnregisterStorage {
    fun read(): String?
    fun write(raw: String)
}

class UnregisterQueue(private val storage: UnregisterStorage) {
    private val gson = Gson()
    private val type = object : TypeToken<List<PendingUnregister>>() {}.type

    @Synchronized
    fun list(): List<PendingUnregister> {
        val raw = storage.read().orEmpty()
        if (raw.isBlank()) return emptyList()
        return runCatching { gson.fromJson<List<PendingUnregister>>(raw, type).orEmpty() }.getOrDefault(emptyList())
    }

    @Synchronized
    fun enqueue(entry: PendingUnregister) {
        val next = list().filterNot { it.userPhone == entry.userPhone && it.fcmToken == entry.fcmToken } + entry
        storage.write(gson.toJson(next))
    }

    @Synchronized
    fun remove(entry: PendingUnregister) {
        val next = list().filterNot { it.userPhone == entry.userPhone && it.fcmToken == entry.fcmToken }
        storage.write(gson.toJson(next))
    }
}
