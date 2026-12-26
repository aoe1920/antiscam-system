package vn.edu.hcmus.smartguard.ui.home

import android.content.Context
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.AlertOverlayState
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.ConfirmGuardianPayload
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.LinkGuardianPayload
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.VietQrPayload
import vn.edu.hcmus.smartguard.domain.AlertReason
import vn.edu.hcmus.smartguard.domain.EntityTypeGuesser
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.domain.SosSender
import vn.edu.hcmus.smartguard.domain.SosStatus
import vn.edu.hcmus.smartguard.domain.VietQrDetector

private const val INVALID_PHONE_MESSAGE = "SĐT không hợp lệ. Nhập số di động Việt Nam gồm 10 chữ số."

private val sosSender by lazy {
    SosSender(CoroutineScope(SupervisorJob() + Dispatchers.Main)) { SmartGuardNetwork.sosApi.triggerSos(it) }
}

data class LookupResult(val subject: String, val risk: RiskDisplay, val detail: String)

@Stable
class HomeController(private val context: Context, private val scope: CoroutineScope) {
    var query by mutableStateOf("")
    var userPhone by mutableStateOf(UserPrefs.getUserPhone(context).orEmpty())
    var guardianPhone by mutableStateOf("")
    var protectedPhone by mutableStateOf("")

    var statusText by mutableStateOf("Sẵn sàng bảo vệ cuộc gọi và thông báo thanh toán.")
        private set
    var loading by mutableStateOf(false)
        private set
    var banner by mutableStateOf(AlertOverlayState.latestBannerMessage)
        private set
    var result by mutableStateOf<LookupResult?>(null)
        private set
    var history by mutableStateOf<List<Map<String, Any>>?>(null)
        private set

    val sos: StateFlow<SosStatus> = sosSender.status

    fun refreshBanner() {
        banner = AlertOverlayState.latestBannerMessage
    }

    fun clearSosResult() = sosSender.clearResult()

    fun sendSos() = sosSender.send(UserPrefs.getUserPhone(context), query, LocationHelper.lastKnown(context))

    fun lookup() {
        val value = query.trim()
        if (VietQrDetector.looksLikeVietQr(value)) verifyVietQr(value) else verifyEntity(value)
    }

    fun onQrScanned(rawQr: String) {
        query = rawQr
        verifyVietQr(rawQr)
    }

    private fun verifyEntity(value: String) = runAction {
        result = null
        val verdict = EntityVerifier.verify(
            entityType = EntityTypeGuesser.guess(value),
            rawValue = value,
            userId = UserPrefs.getUserPhone(context)
        )
        val dangerous = RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)
        val reason = if (dangerous) AlertReason.of(verdict) else verdict.message
        val risk = RiskDisplay.of(verdict.risk_level, verdict.credit_score, verdict.is_whitelisted)
        result = LookupResult(verdict.entity_value, risk, reason)
        statusText = if (RiskPolicy.isUnverified(verdict.risk_level)) {
            "Chưa xác thực được (mất kết nối hoặc máy chủ đang khởi động). Thử lại sau ít phút."
        } else {
            "Kết quả kiểm tra: ${risk.label}."
        }
        if (dangerous) alert(verdict.entity_value, verdict.credit_score, reason)
    }

    private fun verifyVietQr(rawQr: String) = runAction {
        result = null
        runCatching {
            SmartGuardNetwork.api.verifyVietQr(VietQrPayload(qr_payload = rawQr))
        }.onSuccess { env ->
            val d = env.data
            if (d == null) {
                statusText = "Không giải mã được dữ liệu VietQR."
                return@onSuccess
            }
            val check = d.account_verification
            val risk = RiskDisplay.of(check?.risk_level, check?.credit_score, check?.is_whitelisted)
            val amount = d.amount?.let { " - ${it.toLong()}đ" } ?: ""
            result = LookupResult(
                subject = "STK ${d.account_number ?: "?"}",
                risk = risk,
                detail = "VietQR: ${d.bank_name ?: d.bank_bin}$amount"
            )
            statusText = "Kết quả kiểm tra: ${risk.label}."
            if (check != null && RiskPolicy.isDangerous(check.risk_level, check.credit_score, check.trigger_sos)) {
                alert(d.account_number ?: rawQr, check.credit_score, "Tài khoản nhận tiền có mức rủi ro ${check.risk_level}")
            }
        }.onFailure {
            statusText = "Mã QR không phải chuẩn VietQR Napas hoặc mất kết nối."
        }
    }

    fun saveMyPhone() {
        if (!PhoneValidator.isValid(userPhone)) {
            statusText = INVALID_PHONE_MESSAGE
            return
        }
        UserPrefs.setUserPhone(context, userPhone)
        DeviceRegistrar.sync(context)
        statusText = "Đã lưu SĐT của bạn."
    }

    fun inviteGuardian() {
        if (!PhoneValidator.isValid(userPhone) || !PhoneValidator.isValid(guardianPhone)) {
            statusText = INVALID_PHONE_MESSAGE
            return
        }
        UserPrefs.setUserPhone(context, userPhone)
        DeviceRegistrar.sync(context)
        runAction {
            val ok = runCatching {
                SmartGuardNetwork.api.linkGuardian(
                    LinkGuardianPayload(
                        user_phone = PhoneValidator.normalize(userPhone),
                        guardian_phone = PhoneValidator.normalize(guardianPhone),
                        relationship = "Người thân gia đình"
                    )
                )
            }.isSuccess
            statusText = if (ok) "Đã gửi liên kết bảo hộ tới $guardianPhone!" else "Liên kết thất bại hoặc đã tồn tại."
        }
    }

    fun confirmProtected() {
        val myPhone = UserPrefs.getUserPhone(context)
        if (myPhone == null || !PhoneValidator.isValid(protectedPhone)) {
            statusText = "Hãy lưu SĐT của bạn và nhập đúng SĐT người nhờ bảo hộ."
            return
        }
        runAction {
            val ok = runCatching {
                SmartGuardNetwork.api.confirmGuardian(
                    ConfirmGuardianPayload(
                        user_phone = PhoneValidator.normalize(protectedPhone),
                        guardian_phone = myPhone
                    )
                )
            }.isSuccess
            statusText = if (ok) "Đã xác nhận bảo hộ cho $protectedPhone." else "Không tìm thấy lời mời bảo hộ từ số này."
        }
    }

    fun loadHistory() = runAction {
        runCatching {
            SmartGuardNetwork.api.getHistory(userId = UserPrefs.getUserPhone(context)).data.orEmpty()
        }.onSuccess {
            history = it
            statusText = "Đã tải ${it.size} bản ghi lịch sử."
        }.onFailure {
            statusText = "Không tải được lịch sử. Kiểm tra kết nối mạng."
        }
    }

    private fun alert(entity: String, creditScore: Double, reason: String) {
        RedAlertOverlayManager.show(context, entity, creditScore, reason)
        refreshBanner()
    }

    private fun runAction(block: suspend () -> Unit) {
        loading = true
        scope.launch {
            block()
            loading = false
        }
    }
}
