package vn.edu.hcmus.smartguard.alert

import vn.edu.hcmus.smartguard.domain.AlertText
import vn.edu.hcmus.smartguard.domain.RedAlert

data class AlertBanner(val source: AlertSource, val text: String)

object AlertOverlayState {
    @Volatile
    var latestBanner: AlertBanner? = null

    fun emitRedAlert(source: AlertSource, alert: RedAlert) {
        latestBanner = AlertBanner(source, AlertText.banner(alert))
    }
}
