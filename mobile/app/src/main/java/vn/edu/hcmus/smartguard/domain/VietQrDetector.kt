package vn.edu.hcmus.smartguard.domain

/** Nhận diện chuỗi EMVCo VietQR (Napas) người dùng dán vào ô tra cứu. */
object VietQrDetector {
    private const val NAPAS_AID = "A000000727"

    fun looksLikeVietQr(raw: String): Boolean {
        val value = raw.trim()
        return value.startsWith("000201") && value.contains(NAPAS_AID, ignoreCase = true)
    }
}
