import re
from typing import List, Optional
from backend.app.schemas.verification import (
    EntityType,
    RiskLevel,
    VerifyEntityRequest,
    VerifyPostRequest,
    VerificationResult,
    PenaltyBreakdown,
)
from backend.app.services.scoring_service import ScoringService
from backend.app.services.vision_service import VisionService
from backend.app.services.nlp_service import NLPService
from backend.app.services.graph_service import GraphService
from backend.app.core.config import settings

class VerificationService:
    def __init__(self, graph_service: Optional[GraphService] = None):
        self.graph_service = graph_service or GraphService()

    def verify_single_entity(self, request: VerifyEntityRequest) -> VerificationResult:
        val = request.entity_value.strip()
        e_type = request.entity_type

        s_g, depth, reason = self.graph_service.query_entity_risk(val)

        s_s = 60.0 if depth > 0 else 0.0

        score, level, penalties, trigger_sos = ScoringService.calculate_score(
            s_g=s_g,
            s_p=0.0,
            s_s=s_s,
            s_i=0.0
        )

        patterns = [reason] if reason else []
        scenarios = []
        if level in (RiskLevel.HIGH_RISK, RiskLevel.CRITICAL):
            scenarios = [
                f"Cảnh báo: Thực thể {val} liên kết với mạng lưới lừa đảo (khoảng cách {depth} bước).",
                "Hệ thống khuyến cáo: Tuyệt đối không nghe máy, không thực hiện chuyển khoản đến số tài khoản này."
            ]

        return VerificationResult(
            success=True,
            entity_type=e_type.value,
            entity_value=val,
            credit_score=score,
            risk_level=level,
            penalties=penalties,
            detected_patterns=patterns,
            what_if_scenarios=scenarios,
            trigger_sos=trigger_sos,
            graph_depth=depth,
            message="Thẩm định nhanh hoàn tất"
        )

    def verify_post(self, request: VerifyPostRequest) -> VerificationResult:
        all_phone_numbers = list(request.phone_numbers)
        all_bank_accounts = list(request.bank_accounts)
        detected_patterns = []

        extracted = NLPService.extract_vietnamese_entities(request.content)
        all_phone_numbers.extend(extracted["phone_numbers"])
        for acc in extracted["bank_accounts"]:
            if acc not in all_phone_numbers:
                all_bank_accounts.append(acc)

        for qr in request.qr_payloads:
            qr_data = VisionService.parse_vietqr_tlv(qr)
            if qr_data.is_valid and qr_data.account_number:
                all_bank_accounts.append(qr_data.account_number)
                bank_name = VisionService.resolve_bank_name(qr_data.bank_bin, "Napas")
                detected_patterns.append(f"Mã VietQR thụ hưởng: {bank_name} - {qr_data.account_number}")

        from backend.app.services.url_service import UrlService
        from backend.app.services.repositories import OutboxSyncService
        from backend.app.core.pg_store import SupabasePgStore
        url_penalty = 0.0
        for raw_url in extracted["urls"]:
            try:
                u_res = UrlService.inspect_url(raw_url)
                if u_res["url_penalty"] > url_penalty:
                    url_penalty = float(u_res["url_penalty"])
                if u_res["is_malicious"]:
                    detected_patterns.append(f"Tên miền nguy hiểm: {u_res['domain']} ({u_res['threat_type']})")
            except ValueError:
                pass

        known_scam_hashes = list(set(SupabasePgStore.fetch_approved_phashes()) | set(OutboxSyncService.APPROVED_PHASHES))
        s_i = 0.0
        for h in request.image_hashes:
            p_img, dist, matched = VisionService.evaluate_image_similarity(h, known_scam_hashes)
            if p_img > s_i:
                s_i = p_img
                detected_patterns.append(f"Phát hiện ảnh căn hộ trùng lặp với kho lừa đảo (Hamming distance: {dist})")

        from backend.app.services.ml_classifier_service import VietnameseScamMLClassifier
        ml_res = VietnameseScamMLClassifier.predict(request.content)
        s_p, nlp_patterns, what_if_scenarios = NLPService.analyze_deep_with_gemini_fallback(
            request.content, api_key=settings.GEMINI_API_KEY
        )
        tactics, tactic_score = NLPService.classify_tactics(request.content)
        s_p = max(s_p, url_penalty)
        detected_patterns.extend(nlp_patterns)

        max_s_g = 0.0
        max_depth = 0
        linked_entities = set(all_phone_numbers + all_bank_accounts + extracted["social_profiles"])
        for entity in linked_entities:
            penalty, depth, reason = self.graph_service.query_entity_risk(entity)
            if penalty > max_s_g:
                max_s_g = penalty
                max_depth = depth
                if reason:
                    detected_patterns.append(f"Thực thể {entity}: {reason}")

        ml_community_signal = (
            float(ml_res["penalty"]) * 0.45
            if (ml_res["is_scam"] and not NLPService.NEGATED_DEPOSIT_RE.search(request.content.lower()))
            else 0.0
        )
        s_s = max(
            40.0 if max_depth > 0 else 0.0,
            tactic_score * 0.5 if tactics else 0.0,
            ml_community_signal,
        )

        score, level, penalties, trigger_sos = ScoringService.calculate_score(
            s_g=max_s_g,
            s_p=s_p,
            s_s=s_s,
            s_i=s_i,
            tactic_count=len(tactics),
            graph_depth=max_depth,
        )

        extracted["phone_numbers"] = sorted(set(all_phone_numbers))
        extracted["bank_accounts"] = sorted(set(all_bank_accounts))

        return VerificationResult(
            success=True,
            entity_type="post_content",
            entity_value="post_analysis",
            credit_score=score,
            risk_level=level,
            penalties=penalties,
            detected_patterns=detected_patterns,
            detected_tactics=tactics,
            extracted_entities=extracted,
            what_if_scenarios=what_if_scenarios,
            trigger_sos=trigger_sos,
            graph_depth=max_depth,
            ml_scam_probability=ml_res["scam_probability"],
            ml_category=ml_res["predicted_category"],
            message="Thẩm định đa kênh bài đăng hoàn tất"
        )
