package vn.edu.hcmus.smartguard.data.remote

import retrofit2.HttpException
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.util.runSuspendCatching

class OwnerApi(
    private val open: SmartGuardApiService,
    private val signed: SmartGuardApiService,
    private val signedInPhone: () -> String?
) {
    private fun owns(phone: String): Boolean = signedInPhone()?.let { it == PhoneValidator.normalize(phone) } == true

    suspend fun <T> call(phone: String, request: suspend (SmartGuardApiService) -> T): T {
        if (!owns(phone)) return request(open)
        return runSuspendCatching { request(signed) }.getOrElse { error ->
            if (error is HttpException && error.code() in REFUSED) request(open) else throw error
        }
    }

    private companion object {
        val REFUSED = setOf(401, 403)
    }
}
