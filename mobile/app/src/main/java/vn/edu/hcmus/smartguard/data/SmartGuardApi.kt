package vn.edu.hcmus.smartguard.data

import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query
import vn.edu.hcmus.smartguard.BuildConfig
import java.util.concurrent.TimeUnit

data class VerifyEntityPayload(
    val entity_type: String,
    val value: String,
    val channel: String = "ANDROID"
)

data class SosTriggerPayload(
    val user_id: String,
    val suspicious_entity: String,
    val credit_score: Double,
    val incident_type: String = "HIGH_RISK_CALL_OR_TRANSFER",
    val lat: Double = 10.762622,
    val lng: Double = 106.682333
)

data class RegisterDevicePayload(
    val user_phone: String,
    val fcm_token: String,
    val device_state: String = "ONLINE"
)

data class LinkGuardianPayload(
    val user_phone: String,
    val guardian_phone: String,
    val relationship: String
)

data class VerificationDto(
    val entity_type: String,
    val entity_value: String,
    val credit_score: Double,
    val risk_level: String,
    val trigger_sos: Boolean,
    val graph_depth: Int,
    val message: String
)

data class ApiEnvelope<T>(
    val success: Boolean,
    val data: T?,
    val message: String?
)

interface SmartGuardApiService {
    @POST("verify/entity")
    suspend fun verifyEntity(@Body body: VerifyEntityPayload): ApiEnvelope<VerificationDto>

    @POST("sos/trigger")
    suspend fun triggerSos(@Body body: SosTriggerPayload): Map<String, Any>

    @POST("sos/register-device")
    suspend fun registerDevice(@Body body: RegisterDevicePayload): Map<String, Any>

    @POST("sos/link-guardian")
    suspend fun linkGuardian(@Body body: LinkGuardianPayload): Map<String, Any>

    @GET("verify/history")
    suspend fun getHistory(@Query("limit") limit: Int = 20): ApiEnvelope<List<Map<String, Any>>>
}

object SmartGuardNetwork {
    // NFR-1: Fast-Path call screening timeout < 450 ms để tổng thời gian phản hồi < 500 ms
    private val fastClient = OkHttpClient.Builder()
        .connectTimeout(300, TimeUnit.MILLISECONDS)
        .readTimeout(450, TimeUnit.MILLISECONDS)
        .build()

    val api: SmartGuardApiService by lazy {
        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(fastClient)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(SmartGuardApiService::class.java)
    }
}

/**
 * Danh sách đen cục bộ phục vụ dự phòng khi mất kết nối mạng (FR-1.1, NFR-6, TC-07).
 */
object LocalOfflineBlacklist {
    private val KNOWN_CRITICAL_NUMBERS = setOf("0987654321", "0912345678", "1029384756")

    fun checkOffline(entityValue: String): VerificationDto {
        val normalized = entityValue.trim().replace("+84", "0")
        return if (KNOWN_CRITICAL_NUMBERS.contains(normalized)) {
            VerificationDto(
                entity_type = "phone_number",
                entity_value = normalized,
                credit_score = 10.0,
                risk_level = "CRITICAL",
                trigger_sos = true,
                graph_depth = 1,
                message = "Cảnh báo từ danh sách đen cục bộ (chế độ ngoại tuyến)"
            )
        } else {
            VerificationDto(
                entity_type = "phone_number",
                entity_value = normalized,
                credit_score = 50.0,
                risk_level = "UNVERIFIED_OFFLINE",
                trigger_sos = false,
                graph_depth = 0,
                message = "Chưa xác thực do thiết bị đang ngoại tuyến"
            )
        }
    }
}
