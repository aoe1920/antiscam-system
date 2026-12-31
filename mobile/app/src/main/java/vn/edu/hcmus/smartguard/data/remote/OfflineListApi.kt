package vn.edu.hcmus.smartguard.data.remote

import retrofit2.Response
import retrofit2.http.GET
import retrofit2.http.Header

data class OfflineListDto(
    val version: String? = null,
    val algorithm: String? = null,
    val prefix: String? = null,
    val phones: List<String>? = null,
    val accounts: List<String>? = null,
    val total: Int? = null,
    val truncated: Boolean? = null
)

interface OfflineListApi {
    @GET("verify/offline-list")
    suspend fun getOfflineList(
        @Header("If-None-Match") ifNoneMatch: String? = null
    ): Response<ApiEnvelope<OfflineListDto>>
}
