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

data class VietQrPayload(
    val qr_payload: String
)

data class VietQrRiskDto(
    val credit_score: Double,
    val risk_level: String,
    val trigger_sos: Boolean
)

data class VietQrDataDto(
    val bank_bin: String?,
    val bank_name: String?,
    val account_number: String?,
    val amount: Double?,
    val purpose: String?,
    val account_verification: VietQrRiskDto?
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

    @POST("verify/vietqr")
    suspend fun verifyVietQr(@Body body: VietQrPayload): ApiEnvelope<VietQrDataDto>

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
    private val fastClient = OkHttpClient.Builder()
        .connectTimeout(1500, TimeUnit.MILLISECONDS)
        .readTimeout(2000, TimeUnit.MILLISECONDS)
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

object LocalOfflineBlacklist {
    private val KNOWN_CRITICAL_NUMBERS = emptySet<String>()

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
                message = "Cảnh báo từ danh sách đen cục bộ"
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
