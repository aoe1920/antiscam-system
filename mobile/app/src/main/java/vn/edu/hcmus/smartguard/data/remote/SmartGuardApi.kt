package vn.edu.hcmus.smartguard.data.remote

import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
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

    @POST("sos/unregister-device")
    suspend fun unregisterDevice(@Body body: UnregisterDevicePayload): Map<String, Any>

    @GET("/keepalive")
    suspend fun keepAlive(): Map<String, Any>

    @GET("verify/history")
    suspend fun getHistory(
        @Query("user_id") userId: String? = null,
        @Query("limit") limit: Int = HISTORY_MAX
    ): ApiEnvelope<List<Map<String, Any>>>
}

const val HISTORY_MAX = 100
const val HEADER_APP_VERSION = "X-App-Version"

class AppVersionInterceptor(
    private val versionName: String = BuildConfig.VERSION_NAME
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response =
        chain.proceed(
            chain.request().newBuilder()
                .header(HEADER_APP_VERSION, versionName)
                .build()
        )
}

object SmartGuardNetwork {
    private fun buildClient(connectMs: Long, readMs: Long): OkHttpClient {
        val builder = OkHttpClient.Builder()
            .connectTimeout(connectMs, TimeUnit.MILLISECONDS)
            .readTimeout(readMs, TimeUnit.MILLISECONDS)
            .addInterceptor(AppVersionInterceptor())
        if (BuildConfig.DEBUG) {
            builder.addInterceptor(
                HttpLoggingInterceptor().apply { level = HttpLoggingInterceptor.Level.BASIC }
            )
        }
        return builder.build()
    }

    private fun retrofit(client: OkHttpClient): Retrofit =
        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()

    private fun buildApi(client: OkHttpClient): SmartGuardApiService = retrofit(client).create(SmartGuardApiService::class.java)

    @Volatile
    var accountToken: () -> String? = { null }

    @Volatile
    var onTokenRejected: (String) -> Unit = {}

    private val openRetrofit by lazy { retrofit(buildClient(10_000, 60_000)) }

    private val accountRetrofit by lazy {
        val signed = buildClient(10_000, 90_000).newBuilder().addInterceptor { chain ->
            val token = accountToken()
            val request = if (token == null) {
                chain.request()
            } else {
                chain.request().newBuilder().header("Authorization", "Bearer $token").build()
            }
            chain.proceed(request).also { if (token != null && it.code == 401) onTokenRejected(token) }
        }
        retrofit(signed.build())
    }

    fun <T> openService(type: Class<T>): T = openRetrofit.create(type)

    fun <T> accountService(type: Class<T>): T = accountRetrofit.create(type)

    private fun buildSignedVerifyClient(connectMs: Long, readMs: Long): OkHttpClient =
        buildClient(connectMs, readMs).newBuilder().addInterceptor { chain ->
            val token = accountToken()
            val request = if (token == null) {
                chain.request()
            } else {
                chain.request().newBuilder().header("Authorization", "Bearer $token").build()
            }
            chain.proceed(request)
        }.build()

    val api: SmartGuardApiService by lazy { buildApi(buildClient(10_000, 30_000)) }

    val sosApi: SmartGuardApiService by lazy { buildApi(buildClient(10_000, 90_000)) }

    private val signedApi: SmartGuardApiService by lazy { accountService(SmartGuardApiService::class.java) }

    private val signedVerifyRetrofit by lazy { retrofit(buildSignedVerifyClient(10_000, 30_000)) }

    private val signedVerifyApi: SmartGuardApiService by lazy { signedVerifyRetrofit.create(SmartGuardApiService::class.java) }

    private val signedFastVerifyApi: SmartGuardApiService by lazy {
        buildApi(buildSignedVerifyClient(1_500, 2_000))
    }

    val signedPostApi: PostApi by lazy { signedVerifyRetrofit.create(PostApi::class.java) }

    @Volatile
    var accountPhone: () -> String? = { null }

    val ownerApi: OwnerApi by lazy { OwnerApi(api, signedApi) { accountPhone() } }

    val ownerSosApi: OwnerApi by lazy { OwnerApi(sosApi, signedApi) { accountPhone() } }

    val ownerVerifyApi: OwnerApi by lazy { OwnerApi(api, signedVerifyApi) { accountPhone() } }

    val ownerFastVerifyApi: OwnerApi by lazy { OwnerApi(fastApi, signedFastVerifyApi) { accountPhone() } }

    val fastApi: SmartGuardApiService by lazy { buildApi(buildClient(1_500, 2_000)) }

    private const val WARM_UP_INTERVAL_MS = 5 * 60 * 1000L

    @Volatile
    private var lastWarmUpAt = 0L

    fun warmUp() {
        val now = System.currentTimeMillis()
        if (now - lastWarmUpAt < WARM_UP_INTERVAL_MS) return
        lastWarmUpAt = now
        CoroutineScope(Dispatchers.IO).launch {
            runSuspendCatching { api.keepAlive() }
        }
    }
}
