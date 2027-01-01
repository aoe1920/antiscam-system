package vn.edu.hcmus.smartguard.data.remote

import vn.edu.hcmus.smartguard.domain.HistoryEntry
import vn.edu.hcmus.smartguard.domain.ResultDetail
import vn.edu.hcmus.smartguard.domain.ResultReason
import vn.edu.hcmus.smartguard.domain.RiskTone

object SavedLookup {
    fun outcomeOf(entry: HistoryEntry): LookupOutcome {
        val record = entry.record
        val type = typeOf(record["entity_type"] as? String)
        val value = (record["entity_value"] as? String)?.trim().orEmpty()
        val verdict = VerificationDto(
            entity_type = type,
            entity_value = value,
            credit_score = (record["credit_score"] as? Number)?.toDouble() ?: 0.0,
            risk_level = (record["risk_level"] as? String).orEmpty(),
            trigger_sos = false,
            graph_depth = 0,
            message = "",
            penalties = (record["penalty_breakdown"] as? Map<*, *>)?.let(::penaltiesOf),
            what_if_scenarios = (record["what_if_text"] as? String)?.lines()
        )
        return LookupOutcome(
            subject = entry.value,
            risk = entry.risk,
            reason = reasonFor(entry.risk.tone, type),
            entity = value,
            detail = ResultDetail.from(verdict)
        )
    }

    fun noteOf(entry: HistoryEntry): String {
        val score = if (entry.risk.tone == RiskTone.UNKNOWN) "" else ", ${entry.risk.score} trên 100 điểm"
        val saved = if (entry.time == null) "Kết quả đã lưu" else "Kết quả lưu lúc ${entry.time}"
        return "$saved$score. Muốn biết tình trạng mới nhất, hãy kiểm tra lại."
    }

    private fun typeOf(saved: String?): String = when (saved) {
        "phone_number" -> EntityVerifier.TYPE_PHONE
        "bank_account", "qr_code", "vietqr" -> EntityVerifier.TYPE_BANK
        "domain", "url" -> "domain"
        else -> EntityVerifier.TYPE_TEXT
    }

    private fun penaltiesOf(saved: Map<*, *>): PenaltyBreakdownDto {
        fun points(key: String) = (saved[key] as? Number)?.toDouble()
        return PenaltyBreakdownDto(
            graph_penalty = points("graph_penalty"),
            psychology_penalty = points("psychology_penalty"),
            community_penalty = points("community_penalty"),
            image_penalty = points("image_penalty")
        )
    }

    private fun reasonFor(tone: RiskTone, type: String): String = when (tone) {
        RiskTone.SAFE -> "Thuộc danh sách chính thức đã xác minh."
        RiskTone.UNKNOWN -> ResultReason.noRecord(type)
        else -> "Lúc bạn kiểm tra, ${nameOf(type)} có dấu hiệu lừa đảo. Đừng chuyển tiền hoặc gửi mã OTP."
    }

    private fun nameOf(type: String): String = when (type) {
        EntityVerifier.TYPE_PHONE -> "số này"
        EntityVerifier.TYPE_BANK -> "tài khoản này"
        "domain" -> "đường dẫn này"
        else -> "nội dung này"
    }
}
