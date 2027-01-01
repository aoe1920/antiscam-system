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
    fun containsLine(value: String, line: String): Boolean {
        val norm = normalizeLine(line)
        if (norm.isEmpty()) return false
        return lineFingerprint(value, norm) in storage.read()
    }

    @Synchronized
    fun add(values: List<String>, sentAt: Long) {
        if (sentAt <= 0) return
        val fresh = values.map { fingerprint(it, sentAt) }.distinct()
        storage.write((storage.read() - fresh.toSet() + fresh).takeLast(MAX))
    }

    @Synchronized
    fun addLines(value: String, lines: List<String>) {
        val fresh = lines.map(::normalizeLine).filter { it.isNotEmpty() }.map { lineFingerprint(value, it) }.distinct()
        if (fresh.isEmpty()) return
        storage.write((storage.read() - fresh.toSet() + fresh).takeLast(MAX))
    }

    private fun normalizeLine(line: String): String =
        line.trim().replace(WHITESPACE, " ").lowercase()

    private fun sha256(raw: String): String =
        MessageDigest.getInstance("SHA-256").digest(raw.toByteArray()).joinToString("") { "%02x".format(it) }

    private fun fingerprint(value: String, sentAt: Long): String = sha256("$sentAt|$value")

    private fun lineFingerprint(value: String, normalizedLine: String): String = sha256("line|$value|$normalizedLine")

    companion object {
        const val MAX = 200
        private val WHITESPACE = Regex("\\s+")
    }
}
