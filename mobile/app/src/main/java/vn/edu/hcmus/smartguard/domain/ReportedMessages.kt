package vn.edu.hcmus.smartguard.domain

import java.security.MessageDigest

interface ReportedStorage {
    fun read(): List<String>
    fun write(keys: List<String>)
}

class ReportedMessages(private val storage: ReportedStorage) {

    @Synchronized
    fun contains(value: String, sentAt: Long): Boolean = sentAt > 0 && fingerprint(value, sentAt) in storage.read()

    @Synchronized
    fun add(values: List<String>, sentAt: Long) {
        if (sentAt <= 0) return
        val fresh = values.map { fingerprint(it, sentAt) }.distinct()
        storage.write((storage.read() - fresh.toSet() + fresh).takeLast(MAX))
    }

    private fun fingerprint(value: String, sentAt: Long): String =
        MessageDigest.getInstance("SHA-256").digest("$sentAt|$value".toByteArray()).joinToString("") { "%02x".format(it) }

    companion object {
        const val MAX = 200
    }
}
