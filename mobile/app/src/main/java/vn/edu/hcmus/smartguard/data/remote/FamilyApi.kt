package vn.edu.hcmus.smartguard.data.remote

import com.google.gson.JsonElement
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query

data class FamilyMemberDto(
    val phone: String? = null,
    val full_name: String? = null,
    val status: String? = null,
    val is_owner: Boolean? = null,
    val is_me: Boolean? = null,
    val muted: Boolean? = null,
    val can_view_my_history: Boolean? = null,
    val shares_history_with_me: Boolean? = null
)

data class FamilyDto(
    val id: String? = null,
    val owner_phone: String? = null,
    val is_owner: Boolean? = null,
    val members: List<FamilyMemberDto?>? = null
)

data class FamilyInviteDto(
    val family_id: String? = null,
    val owner_phone: String? = null,
    val owner_name: String? = null,
    val invited_by_phone: String? = null,
    val invited_by_name: String? = null,
    val member_count: Int? = null
)

data class FamilyViewDto(val family: FamilyDto? = null, val invites: List<FamilyInviteDto?>? = null)

data class FamilyAlertDto(
    val alert_id: String? = null,
    val user_phone: String? = null,
    val full_name: String? = null,
    val suspicious_entity: String? = null,
    val credit_score: Double? = null,
    val sent_time: String? = null
)

data class FamilyAlertsDto(val alerts: List<FamilyAlertDto?>? = null)

data class FamilyMemberPayload(val phone: String, val member_phone: String)

data class FamilyRespondPayload(val phone: String, val family_id: String, val accept: Boolean)

data class FamilyLeavePayload(val phone: String)

data class FamilyMutePayload(val phone: String, val member_phone: String, val muted: Boolean)

data class FamilyPhonePayload(val phone: String)

data class FamilyCodeDto(
    val code: String? = null,
    val qr: List<String>? = null,
    val expires_in_sec: Int? = null,
    val expires_at: String? = null
)

data class FamilyInviteByCodePayload(val phone: String, val code: String)

data class FamilyHistoryAccessPayload(
    val phone: String,
    val member_phone: String,
    val allowed: Boolean
)

data class FamilySharedHistoryItemDto(
    val entity_type: String? = null,
    val label: String? = null,
    val risk_level: String? = null,
    val created_at: String? = null
)

data class FamilySharedHistoryDto(
    val items: List<FamilySharedHistoryItemDto?>? = null
)

interface FamilyApi {
    @GET("family")
    suspend fun view(@Query("phone") phone: String): ApiEnvelope<FamilyViewDto>

    @GET("family/alerts")
    suspend fun alerts(@Query("phone") phone: String, @Query("limit") limit: Int = 20): ApiEnvelope<FamilyAlertsDto>

    @POST("family/invite")
    suspend fun invite(@Body body: FamilyMemberPayload): ApiEnvelope<JsonElement>

    @POST("family/my-code")
    suspend fun myCode(@Body body: FamilyPhonePayload): ApiEnvelope<FamilyCodeDto>

    @POST("family/invite-by-code")
    suspend fun inviteByCode(@Body body: FamilyInviteByCodePayload): ApiEnvelope<JsonElement>

    @POST("family/history-access")
    suspend fun setHistoryAccess(@Body body: FamilyHistoryAccessPayload): ApiEnvelope<JsonElement>

    @GET("family/history")
    suspend fun sharedHistory(
        @Query("phone") phone: String,
        @Query("member_phone") memberPhone: String,
        @Query("limit") limit: Int = 20
    ): ApiEnvelope<FamilySharedHistoryDto>

    @POST("family/respond")
    suspend fun respond(@Body body: FamilyRespondPayload): ApiEnvelope<JsonElement>

    @POST("family/leave")
    suspend fun leave(@Body body: FamilyLeavePayload): ApiEnvelope<JsonElement>

    @POST("family/remove")
    suspend fun remove(@Body body: FamilyMemberPayload): ApiEnvelope<JsonElement>

    @POST("family/mute")
    suspend fun mute(@Body body: FamilyMutePayload): ApiEnvelope<JsonElement>
}
