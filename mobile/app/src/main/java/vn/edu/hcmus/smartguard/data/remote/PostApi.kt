package vn.edu.hcmus.smartguard.data.remote

import okhttp3.MultipartBody
import retrofit2.http.Body
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Query
import vn.edu.hcmus.smartguard.domain.ProtectionMode

data class PenaltyBreakdownDto(
    val graph_penalty: Double? = null,
    val psychology_penalty: Double? = null,
    val community_penalty: Double? = null,
    val image_penalty: Double? = null
)

data class ExtractedEntitiesDto(
    val phone_numbers: List<String?>? = null,
    val bank_accounts: List<String?>? = null,
    val urls: List<String?>? = null,
    val social_profiles: List<String?>? = null
)

data class ImagePhashDto(
    val calculated_phash: String? = null,
    val is_duplicate_scam_image: Boolean? = null,
    val min_hamming_distance: Int? = null,
    val penalty_score: Double? = null
)

data class VerifyPostPayload(
    val content: String,
    val image_hashes: List<String> = emptyList(),
    val protection_mode: String = ProtectionMode.STRICT.wire
)

interface PostApi {
    @Multipart
    @POST("verify/image-phash")
    suspend fun verifyImagePhash(@Part image: MultipartBody.Part): ApiEnvelope<ImagePhashDto>

    @POST("verify/post")
    suspend fun verifyPost(
        @Body body: VerifyPostPayload,
        @Query("user_id") userId: String? = null
    ): ApiEnvelope<VerificationDto>

    companion object {
        val default: PostApi by lazy { SmartGuardNetwork.openService(PostApi::class.java) }
    }
}
