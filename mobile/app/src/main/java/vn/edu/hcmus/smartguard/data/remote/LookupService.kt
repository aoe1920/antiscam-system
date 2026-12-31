package vn.edu.hcmus.smartguard.data.remote

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import retrofit2.HttpException
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.domain.LookupRequest
import vn.edu.hcmus.smartguard.domain.PhoneFormat
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.PlainLanguage
import vn.edu.hcmus.smartguard.domain.ProtectionMode
import vn.edu.hcmus.smartguard.domain.ReportTarget
import vn.edu.hcmus.smartguard.domain.ResultDetail
import vn.edu.hcmus.smartguard.domain.ResultReason
import vn.edu.hcmus.smartguard.domain.RiskDisplay
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.util.runSuspendCatching

data class LookupOutcome(
    val subject: String,
    val risk: RiskDisplay,
    val reason: String,
    val tactics: List<String> = emptyList(),
    val facts: List<Pair<String, String>> = emptyList(),
    val dangerous: Boolean = false,
    val entity: String = subject,
    val detail: ResultDetail = ResultDetail(),
    val graphKey: String? = null,
    val reportTarget: ReportTarget? = null,
    val notice: String? = null
)

class LookupService(
    private val api: SmartGuardApiService = SmartGuardNetwork.api,
    private val posts: PostApi = PostApi.default,
    private val ownerVerifyApi: OwnerApi? = if (api === SmartGuardNetwork.api) SmartGuardNetwork.ownerVerifyApi else null,
    private val signedPosts: PostApi? = if (posts === PostApi.default) SmartGuardNetwork.signedPostApi else null,
    private val signedInPhone: () -> String? = { SmartGuardNetwork.accountPhone() }
) {

    private fun ownsPhone(userId: String?): Boolean {
        val clean = userId?.trim()?.takeIf { it.isNotEmpty() } ?: return false
        return signedInPhone()?.let { it == PhoneValidator.normalize(clean) } == true
    }

    suspend fun lookup(
        request: LookupRequest.Entity,
        userId: String?,
        protection: ProtectionMode = ProtectionMode.STRICT
    ): LookupOutcome {
        val raw = EntityVerifier.verify(request.type, request.value, userId, api, protection, ownerApi = ownerVerifyApi)
        val verdict = if (raw.entity_value == POST_INTERNAL_VALUE) {
            raw.copy(entity_value = request.value.trim())
        } else {
            raw
        }
        return outcomeFrom(request.type, verdict)
    }

    suspend fun lookupPost(
        content: String,
        image: PickedImage,
        userId: String?,
        protection: ProtectionMode = ProtectionMode.STRICT
    ): LookupOutcome {
        val text = content.trim()
        val phash = runSuspendCatching {
            posts.verifyImagePhash(image.part("image")).data?.calculated_phash?.trim()?.takeIf { it.isNotEmpty() }
        }.getOrNull()
        val hashes = if (phash != null) listOf(phash) else emptyList()
        val notice = if (phash == null) IMAGE_READ_NOTICE else null
        val cleanUserId = userId?.trim()?.takeIf { it.isNotEmpty() }
        val payload = VerifyPostPayload(text, hashes, protection.wire)
        val remote = runSuspendCatching {
            callPost(payload, cleanUserId)
        }.getOrNull()?.completedPost(text)
        val verdict = remote ?: EntityVerifier.offline(EntityVerifier.TYPE_TEXT, text)
        return outcomeFrom(EntityVerifier.TYPE_TEXT, verdict, notice)
    }

    private suspend fun callPost(payload: VerifyPostPayload, userId: String?): VerificationDto? {
        val authPosts = signedPosts
        if (authPosts == null || !ownsPhone(userId)) {
            return posts.verifyPost(payload, userId = userId).data
        }
        return runSuspendCatching {
            authPosts.verifyPost(payload, userId = userId).data
        }.getOrElse { err ->
            if (err is HttpException && err.code() in REFUSED_CODES) {
                posts.verifyPost(payload, userId = userId).data
            } else {
                throw err
            }
        }
    }

    suspend fun lookup(request: LookupRequest.VietQr, userId: String? = null): LookupOutcome {
        val cleanUserId = userId?.trim()?.takeIf { it.isNotEmpty() }
        val payload = VietQrPayload(qr_payload = request.payload, user_id = cleanUserId)
        val answer = runSuspendCatching {
            val owner = ownerVerifyApi
            if (cleanUserId != null && owner != null) {
                owner.call(cleanUserId) { it.verifyVietQr(payload).data }
            } else {
                api.verifyVietQr(payload).data
            }
        }
        val data = answer.getOrNull()
        if (data == null) {
            val rejected = (answer.exceptionOrNull() as? HttpException)?.code() in REJECTED_CODES
            return LookupOutcome(QR_SUBJECT, RiskDisplay.UNVERIFIED, if (rejected) QR_REJECTED else ResultReason.UNVERIFIED)
        }
        val account = data.account_number?.trim().orEmpty()
        val facts = listOfNotNull(
            (data.bank_name ?: data.bank_bin)?.takeIf { it.isNotBlank() }?.let { "Ngân hàng" to it },
            account.takeIf { it.isNotEmpty() }?.let { "Số tài khoản" to it },
            data.amount?.takeIf { it > 0 }?.let { "Số tiền" to formatMoney(it) },
            data.purpose?.takeIf { it.isNotBlank() }?.let { "Nội dung" to it }
        )
        if (account.isEmpty()) return LookupOutcome(QR_SUBJECT, RiskDisplay.of(null, null, null), QR_WITHOUT_ACCOUNT, facts = facts)

        val check = data.account_verification?.takeIf { it.isUsable() }
            ?: return LookupOutcome(account, RiskDisplay.UNVERIFIED, ResultReason.UNVERIFIED, facts = facts)
        val risk = RiskDisplay.of(check.risk_level, check.credit_score, check.is_whitelisted)
        val unverified = RiskPolicy.isUnverified(check.risk_level)
        val reason = when {
            unverified -> ResultReason.UNVERIFIED
            risk.tone == RiskTone.SAFE -> "Tài khoản nhận tiền thuộc danh sách chính thức đã xác minh."
            risk.tone == RiskTone.UNKNOWN -> ResultReason.noRecord(EntityVerifier.TYPE_BANK)
            else -> "Tài khoản nhận tiền có liên kết với báo cáo lừa đảo."
        }
        val dangerous = !unverified && RiskPolicy.isDangerous(check.risk_level, check.credit_score, check.trigger_sos)
        val graphKey = if (unverified) null else account
        val reportTarget = if (unverified || risk.tone == RiskTone.SAFE) null else ReportTarget(EntityVerifier.TYPE_BANK, account)
        val detail = if (unverified) {
            ResultDetail()
        } else {
            ResultDetail.from(
                VerificationDto(
                    entity_type = EntityVerifier.TYPE_BANK,
                    entity_value = account,
                    credit_score = check.credit_score,
                    risk_level = check.risk_level,
                    trigger_sos = check.trigger_sos,
                    graph_depth = check.graph_depth ?: 0,
                    message = reason,
                    is_whitelisted = check.is_whitelisted,
                    what_if_scenarios = check.what_if_scenarios,
                    score_explanation = check.score_explanation,
                    graph_path = check.graph_path,
                    graph_note = check.graph_note
                )
            )
        }
        return LookupOutcome(
            subject = account,
            risk = risk,
            reason = reason,
            facts = facts,
            dangerous = dangerous,
            detail = detail,
            graphKey = graphKey,
            reportTarget = reportTarget
        )
    }

    private fun outcomeFrom(requestType: String, verdict: VerificationDto, notice: String? = null): LookupOutcome {
        val risk = RiskDisplay.of(verdict.risk_level, verdict.credit_score, verdict.is_whitelisted)
        val reason = ResultReason.of(verdict, risk.tone)
        val tactics = PlainLanguage.tactics(verdict.detected_tactics)
        val dangerous = RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)
        val unverified = RiskPolicy.isUnverified(verdict.risk_level)
        val isPhoneOrBank = requestType == EntityVerifier.TYPE_PHONE || requestType == EntityVerifier.TYPE_BANK
        val entityValue = verdict.entity_value
        val graphKey = if (unverified) null else resolveGraphKey(verdict, isPhoneOrBank)
        val reportTarget = if (unverified || !isPhoneOrBank || risk.tone == RiskTone.SAFE) {
            null
        } else {
            entityValue.trim().takeIf { it.isNotEmpty() }?.let { ReportTarget(requestType, it) }
        }
        return LookupOutcome(
            subject = if (requestType == EntityVerifier.TYPE_PHONE) PhoneFormat.format(entityValue) else entityValue,
            risk = risk,
            reason = if (tactics.isNotEmpty() && reason == tactics.joinToString("; ")) ResultReason.TACTICS else reason,
            tactics = tactics,
            dangerous = dangerous,
            entity = entityValue,
            detail = if (unverified) ResultDetail() else ResultDetail.from(verdict),
            graphKey = graphKey,
            reportTarget = reportTarget,
            notice = if (unverified) null else notice
        )
    }

    private fun resolveGraphKey(verdict: VerificationDto, isPhoneOrBank: Boolean): String? {
        val extracted = verdict.extracted_entities
        val firstBank = extracted?.bank_accounts.orEmpty().firstNotNullOfOrNull { it?.trim()?.takeIf(String::isNotEmpty) }
        if (firstBank != null) return firstBank
        val firstPhone = extracted?.phone_numbers.orEmpty().firstNotNullOfOrNull { it?.trim()?.takeIf(String::isNotEmpty) }
        if (firstPhone != null) return firstPhone
        return if (isPhoneOrBank) verdict.entity_value.trim().takeIf { it.isNotEmpty() } else null
    }

    private fun VerificationDto.completedPost(content: String): VerificationDto? {
        if (!credit_score.isFinite()) return null
        val rawLevel: String? = risk_level
        val level = rawLevel?.takeIf { it in RiskPolicy.LEVELS }
        if (credit_score == 0.0 && level != "CRITICAL") return null
        val rawMessage: String? = message
        return copy(
            entity_type = EntityVerifier.TYPE_TEXT,
            entity_value = content,
            risk_level = level ?: RiskPolicy.levelForScore(credit_score),
            message = if (rawMessage.isNullOrBlank()) "" else rawMessage
        )
    }

    private fun VietQrRiskDto.isUsable(): Boolean = credit_score.isFinite() && (credit_score != 0.0 || risk_level == "CRITICAL")

    companion object {
        const val IMAGE_READ_NOTICE = "Không đọc được ảnh nên chỉ kiểm tra phần chữ."
        private const val POST_INTERNAL_VALUE = "post_analysis"
        private const val QR_SUBJECT = "Mã VietQR"
        private const val QR_REJECTED = "Mã QR bị hỏng hoặc không đúng chuẩn VietQR. Hỏi lại người gửi trước khi chuyển khoản."
        private const val QR_WITHOUT_ACCOUNT =
            "Mã QR không có số tài khoản nhận tiền nên chưa kiểm tra được. Hỏi lại người gửi trước khi chuyển khoản."
        private val REJECTED_CODES = setOf(400, 422)
        private val REFUSED_CODES = setOf(401, 403)

        fun formatMoney(amount: Double): String =
            DecimalFormat("#,##0", DecimalFormatSymbols(Locale.US).apply { groupingSeparator = '.' }).format(amount) + " đ"
    }
}
