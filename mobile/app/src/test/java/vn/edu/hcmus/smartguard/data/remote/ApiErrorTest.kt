package vn.edu.hcmus.smartguard.data.remote

import java.io.IOException
import java.net.SocketTimeoutException
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class ApiErrorTest {
    private val fallback = "Không gửi được."

    @Test
    fun readsTheMessageWrittenByTheServer() {
        val body = """{"detail":{"code":"INVALID_IMAGE","message":"Không thể xử lý tệp ảnh"}}"""
        assertEquals("Không thể xử lý tệp ảnh", ApiError.fromHttp(400, body, fallback))
        assertEquals("Sai định dạng", ApiError.fromHttp(400, """{"detail":"Sai định dạng"}""", fallback))
    }

    @Test
    fun validationListsAndBrokenBodiesFallBack() {
        assertEquals(ApiError.FORMAT, ApiError.fromHttp(422, """{"detail":[{"loc":["body"],"msg":"field required"}]}""", fallback))
        assertEquals(fallback, ApiError.fromHttp(404, "<html>", fallback))
        assertEquals(fallback, ApiError.fromHttp(400, null, fallback))
        assertEquals(ApiError.TOO_FAST, ApiError.fromHttp(429, "", fallback))
    }

    @Test
    fun serverFailuresNeverShowInternalText() {
        assertEquals(ApiError.SERVER, ApiError.fromHttp(500, """{"detail":"Traceback psycopg2"}""", fallback))
    }

    @Test
    fun namesNetworkProblems() {
        assertEquals(ApiError.TIMEOUT, ApiError.message(SocketTimeoutException(), fallback))
        assertEquals(ApiError.NETWORK, ApiError.message(IOException(), fallback))
        assertEquals(fallback, ApiError.message(IllegalStateException(), fallback))
        val body = """{"detail":{"message":"Đã tồn tại"}}""".toResponseBody("application/json".toMediaType())
        assertEquals("Đã tồn tại", ApiError.message(HttpException(Response.error<Any>(400, body)), fallback))
    }
}
