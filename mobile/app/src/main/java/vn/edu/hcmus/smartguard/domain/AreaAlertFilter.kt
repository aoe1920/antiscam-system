package vn.edu.hcmus.smartguard.domain

data class IncomingAreaAlert(
    val alertId: String,
    val title: String,
    val body: String,
    val location: LatLng,
    val radiusMeters: Double,
    val riskLevel: String?
)

data class DeviceFix(
    val coords: LatLng,
    val capturedAtMs: Long
)

object AreaAlertFilter {
    const val TYPE_AREA_ALERT = "AREA_ALERT"
    const val TOPIC_AREA_ALERTS = "area-alerts-v1"
    const val DEFAULT_RADIUS_METERS = 3_000.0
    const val MAX_LOCATION_AGE_MS = 24 * 60 * 60 * 1000L

    fun parse(data: Map<String, String>): IncomingAreaAlert? {
        if (data["type"] != TYPE_AREA_ALERT) return null
        val alertId = data["alert_id"]?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val lat = data["lat"]?.trim()?.toDoubleOrNull() ?: return null
        val lng = data["lng"]?.trim()?.toDoubleOrNull() ?: return null
        val coords = LatLng(lat, lng).takeIf { it.isValid() } ?: return null
        val radius = data["radius_m"]?.trim()?.toDoubleOrNull()?.takeIf { it.isFinite() && it > 0.0 }
            ?: DEFAULT_RADIUS_METERS
        val title = data["title"]?.trim()?.takeIf { it.isNotEmpty() } ?: "Cảnh báo lừa đảo gần bạn"
        val body = data["body"]?.trim()?.takeIf { it.isNotEmpty() } ?: "Mở SmartGuard để xem trên bản đồ."
        return IncomingAreaAlert(
            alertId = alertId,
            title = title,
            body = body,
            location = coords,
            radiusMeters = radius,
            riskLevel = data["risk_level"]?.trim()?.takeIf { it.isNotEmpty() }
        )
    }

    fun shouldShow(
        alert: IncomingAreaAlert,
        enabled: Boolean,
        alreadySeen: Boolean,
        deviceFix: DeviceFix?,
        nowMs: Long
    ): Boolean {
        if (!enabled || alreadySeen) return false
        if (deviceFix == null || !deviceFix.coords.isValid()) return false
        if (deviceFix.capturedAtMs <= 0L) return false
        val age = nowMs - deviceFix.capturedAtMs
        if (age > MAX_LOCATION_AGE_MS || age < -60_000L) return false
        return GeoDistance.meters(deviceFix.coords, alert.location) <= alert.radiusMeters
    }
}
