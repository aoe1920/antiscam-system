package vn.edu.hcmus.smartguard.data.remote

import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Test

class AppVersionHeaderTest {

    @Test
    fun interceptorAddsAppVersionHeaderAndPreservesAuthorization() {
        var seenVersion: String? = null
        var seenAuth: String? = null

        val client = OkHttpClient.Builder()
            .addInterceptor(AppVersionInterceptor("1.0.2"))
            .addInterceptor { chain ->
                seenVersion = chain.request().header(HEADER_APP_VERSION)
                seenAuth = chain.request().header("Authorization")
                Response.Builder()
                    .request(chain.request())
                    .protocol(Protocol.HTTP_1_1)
                    .code(200)
                    .message("OK")
                    .body("{}".toResponseBody())
                    .build()
            }
            .build()

        val req = Request.Builder()
            .url("http://127.0.0.1/api/v1/scoring/config")
            .header("Authorization", "Bearer test-token")
            .build()

        client.newCall(req).execute().use { resp ->
            assertEquals(200, resp.code)
        }
        assertEquals("1.0.2", seenVersion)
        assertEquals("Bearer test-token", seenAuth)
    }
}
