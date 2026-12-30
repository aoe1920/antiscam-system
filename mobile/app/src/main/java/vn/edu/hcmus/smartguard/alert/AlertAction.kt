package vn.edu.hcmus.smartguard.alert

enum class AlertAction { HANG_UP, CALL_FAMILY, SEE_PLACE }

fun AlertSource.actionsOnCard(sos: SosAlertActions, canHangUp: Boolean): List<AlertAction> = listOfNotNull(
    AlertAction.HANG_UP.takeIf { this == AlertSource.CALL && canHangUp },
    AlertAction.CALL_FAMILY.takeIf { sos.callPhone != null },
    AlertAction.SEE_PLACE.takeIf { sos.location != null }
)
