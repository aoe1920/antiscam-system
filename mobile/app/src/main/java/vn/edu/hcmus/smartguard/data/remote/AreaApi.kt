package vn.edu.hcmus.smartguard.data.remote

import retrofit2.http.GET
import retrofit2.http.Query

data class AreaAlertDto(
    val id: String? = null,
    val title: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val distance_meters: Double? = null,
    val reported_at: String? = null,
    val risk_level: String? = null
)

interface AreaApi {
    @GET("alerts/nearby")
    suspend fun nearbyAlerts(
        @Query("lat") lat: Double? = null,
        @Query("lng") lng: Double? = null,
        @Query("radius_km") radiusKm: Int = 3
    ): ApiEnvelope<List<AreaAlertDto?>>
}
