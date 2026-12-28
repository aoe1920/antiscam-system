package vn.edu.hcmus.smartguard.alert

import vn.edu.hcmus.smartguard.domain.AlertText

data class AlertBanner(val source: AlertSource, val text: String)

object AlertOverlayState {
    @Volatile
    var latestBanner: AlertBanner? = null

    fun emitRedAlert(source: AlertSource, entity: String, creditScore: Double, reason: String) {
        latestBanner = AlertBanner(source, AlertText.banner(entity, creditScore, reason))
    }
}
