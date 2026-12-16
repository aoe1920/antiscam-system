package vn.edu.hcmus.smartguard.data.remote

import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query
import vn.edu.hcmus.smartguard.BuildConfig
import vn.edu.hcmus.smartguard.util.runSuspendCatching

interface SmartGuardApiService {
    @POST("verify/entity")
    suspend fun verifyEntity(@Body body: VerifyEntityPayload): ApiEnvelope<VerificationDto>

    @POST("verify/url")
    suspend fun verifyUrl(@Body body: UrlInspectPayload): ApiEnvelope<UrlInspectDto>

    @POST("verify/vietqr")
    suspend fun verifyVietQr(@Body body: VietQrPayload): ApiEnvelope<VietQrDataDto>

    @POST("sos/trigger")
    suspend fun triggerSos(@Body body: SosTriggerPayload): Map<String, Any>

    @POST("sos/register-device")
    suspend fun registerDevice(@Body body: RegisterDevicePayload): Map<String, Any>

    @POST("sos/link-guardian")
    suspend fun linkGuardian(@Body body: LinkGuardianPayload): Map<String, Any>

    @POST("sos/confirm-guardian")
    suspend fun confirmGuardian(@Body body: ConfirmGuardianPayload): Map<String, Any>

    /** Đường dẫn tuyệt đối: /keepalive nằm ở gốc máy chủ, không nằm dưới /api/v1 (cùng endpoint cronjob BE-1 dùng). */
    @GET("/keepalive")
    suspend fun keepAlive(): Map<String, Any>

    @GET("verify/history")
    suspend fun getHistory(
        @Query("user_id") userId: String? = null,
        @Query("limit") limit: Int = 20
    ): ApiEnvelope<List<Map<String, Any>>>
}

object SmartGuardNetwork {
    private fun buildClient(connectMs: Long, readMs: Long): OkHttpClient {
        val builder = OkHttpClient.Builder()
            .connectTimeout(connectMs, TimeUnit.MILLISECONDS)
            .readTimeout(readMs, TimeUnit.MILLISECONDS)
        if (BuildConfig.DEBUG) {
            builder.addInterceptor(
                HttpLoggingInterceptor().apply { level = HttpLoggingInterceptor.Level.BASIC }
            )
        }
        return builder.build()
    }

    private fun buildApi(client: OkHttpClient): SmartGuardApiService =
        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(SmartGuardApiService::class.java)

    val api: SmartGuardApiService by lazy { buildApi(buildClient(10_000, 30_000)) }

    val fastApi: SmartGuardApiService by lazy { buildApi(buildClient(1_500, 2_000)) }

    private const val WARM_UP_INTERVAL_MS = 5 * 60 * 1000L

    @Volatile
    private var lastWarmUpAt = 0L

    /**
     * Render gói free cho backend ngủ sau ~15 phút; đánh thức mất 30–50 giây, lâu hơn hẳn
     * mức chờ 3.5 giây của lọc cuộc gọi. Gọi /keepalive khi người dùng mở app để backend
     * kịp thức trước cuộc gọi hay tin nhắn kế tiếp. Không quá 1 lần mỗi 5 phút.
     * Bổ trợ cho cronjob /keepalive phía backend (BE-1), không thay thế nó.
     */
    fun warmUp() {
        val now = System.currentTimeMillis()
        if (now - lastWarmUpAt < WARM_UP_INTERVAL_MS) return
        lastWarmUpAt = now
        CoroutineScope(Dispatchers.IO).launch {
            runSuspendCatching { api.keepAlive() }
        }
    }
}
