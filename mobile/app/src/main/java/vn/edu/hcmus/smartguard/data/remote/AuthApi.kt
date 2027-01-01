package vn.edu.hcmus.smartguard.data.remote

import retrofit2.http.Body
import retrofit2.http.POST

data class LoginPayload(
    val phone: String,
    val password: String
) {
    override fun toString(): String = "LoginPayload(redacted)"
}

data class RegisterPayload(
    val full_name: String,
    val phone: String,
    val email: String? = null,
    val password: String,
    val role: String = "user"
) {
    override fun toString(): String = "RegisterPayload(role=$role)"
}

data class AuthUserDto(
    val user_id: String? = null,
    val full_name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val role: String? = null
) {
    override fun toString(): String = "AuthUserDto(userId=$user_id, role=$role)"
}

data class LoginDataDto(
    val access_token: String? = null,
    val token_type: String? = null,
    val expires_in: Double? = null,
    val user: AuthUserDto? = null
) {
    override fun toString(): String = "LoginDataDto(expiresIn=$expires_in)"
}

data class RegisterDataDto(
    val user_id: String? = null,
    val full_name: String? = null,
    val phone: String? = null,
    val role: String? = null,
    val created_at: String? = null
) {
    override fun toString(): String = "RegisterDataDto(userId=$user_id, role=$role)"
}

interface AuthApi {
    @POST("auth/login")
    suspend fun login(@Body body: LoginPayload): ApiEnvelope<LoginDataDto>

    @POST("auth/register")
    suspend fun register(@Body body: RegisterPayload): ApiEnvelope<RegisterDataDto>

    @POST("auth/refresh")
    suspend fun refresh(): ApiEnvelope<LoginDataDto>
}
