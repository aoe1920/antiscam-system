package vn.edu.hcmus.smartguard.service

object AlertOverlayState {
    @Volatile
    var latestBannerMessage: String? = null

    fun emitRedAlert(entity: String, creditScore: Double, reason: String) {
        latestBannerMessage = "CẢNH BÁO ĐỎ: $entity (Điểm tín nhiệm: $creditScore/100) — $reason"
    }
}
