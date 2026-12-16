package vn.edu.hcmus.smartguard.data.local

import vn.edu.hcmus.smartguard.data.remote.VerificationDto
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskPolicy

object LocalOfflineBlacklist {
    @Volatile
    private var numbers: Set<String> = emptySet()

    fun setNumbers(values: Collection<String>) {
        numbers = values.map { PhoneValidator.normalize(it) }.filter { it.isNotEmpty() }.toSet()
    }

    fun checkOffline(entityValue: String): VerificationDto {
        val normalized = PhoneValidator.normalize(entityValue)
        return if (numbers.contains(normalized)) {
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
                risk_level = RiskPolicy.LEVEL_UNVERIFIED,
                trigger_sos = false,
                graph_depth = 0,
                message = "Chưa xác thực do thiết bị đang ngoại tuyến"
            )
        }
    }
}
