package vn.edu.hcmus.smartguard.data.remote

import retrofit2.http.GET
import retrofit2.http.Query

data class OldLinkDto(val phone: String? = null, val full_name: String? = null, val is_confirmed: Boolean? = null)

data class OldLinksDto(val guardians: List<OldLinkDto?>? = null, val wards: List<OldLinkDto?>? = null)

interface OldLinkApi {
    @GET("sos/guardians")
    suspend fun links(@Query("phone") phone: String): ApiEnvelope<OldLinksDto>
}
