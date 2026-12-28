package vn.edu.hcmus.smartguard.alert

import vn.edu.hcmus.smartguard.domain.AlertText

object AlertOverlayState {
    @Volatile
    var latestBannerMessage: String? = null

    fun emitRedAlert(entity: String?, creditScore: Double, reason: String) {
        latestBannerMessage = AlertText.banner(entity, creditScore, reason)
    }
}
