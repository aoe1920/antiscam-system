package vn.edu.hcmus.smartguard.data.remote

import com.google.gson.JsonElement
import com.google.gson.JsonParser
import java.io.IOException
import java.net.SocketTimeoutException
import retrofit2.HttpException

object ApiError {
    const val NETWORK = "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."
    const val TIMEOUT = "Máy chủ phản hồi quá lâu. Thử lại sau ít phút."
    const val SERVER = "Máy chủ đang gặp sự cố. Thử lại sau ít phút."
    const val FORMAT = "Dữ liệu gửi đi chưa đúng định dạng."
    const val TOO_FAST = "Bạn thao tác quá nhanh. Đợi một lát rồi thử lại."

    fun message(error: Throwable, fallback: String): String = when (error) {
        is HttpException -> fromHttp(error.code(), bodyOf(error), fallback)
        is SocketTimeoutException -> TIMEOUT
        is IOException -> NETWORK
        else -> fallback
    }

    fun fromHttp(status: Int, body: String?, fallback: String): String {
        val detail = detailOf(body)
        val written = when {
            detail == null || detail.isJsonNull -> null
            detail.isJsonObject -> detail.asJsonObject.get("message")?.takeIf { it.isText() }?.asString
            detail.isText() -> detail.asString
            else -> null
        }?.trim()?.takeIf { it.isNotEmpty() }
        return when {
            status >= 500 -> SERVER
            written != null -> written
            status == 422 -> FORMAT
            status == 429 -> TOO_FAST
            else -> fallback
        }
    }

    private fun detailOf(body: String?): JsonElement? = runCatching {
        JsonParser.parseString(body.orEmpty()).takeIf { it.isJsonObject }?.asJsonObject?.get("detail")
    }.getOrNull()

    private fun JsonElement.isText() = isJsonPrimitive && asJsonPrimitive.isString

    private fun bodyOf(error: HttpException): String? = runCatching { error.response()?.errorBody()?.string() }.getOrNull()
}
