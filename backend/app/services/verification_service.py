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
        """
        [Fast-Path] Thẩm định tức thì một thực thể đơn lẻ (< 100 ms)
        Phục vụ trực tiếp cho CallScreeningService của Android và tra cứu nhanh.
        """
        val = request.entity_value.strip()
        e_type = request.entity_type

        # 1. Tra cứu đồ thị đa bước (Graph Traversal)
        s_g, depth, reason = self.graph_service.query_entity_risk(val)

        # 2. Điểm phạt cộng đồng (nếu có lý do xác minh)
        s_s = 60.0 if depth > 0 else 0.0

        # 3. Tính điểm tín nhiệm đa yếu tố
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
        """
        [Deep-Path] Thẩm định đa kênh bài đăng / tin nhắn chuyên sâu
        Tích hợp: Giải mã VietQR, so khớp ảnh pHash, NLP phân tích kịch bản và Graph Traversal.
        """
        all_phone_numbers = list(request.phone_numbers)
        all_bank_accounts = list(request.bank_accounts)
        detected_patterns = []

        # 1. Trích xuất tự động số điện thoại, STK, URL và mạng xã hội từ văn bản (FR-2.3, TC-12)
        extracted = NLPService.extract_vietnamese_entities(request.content)
        all_phone_numbers.extend(extracted["phone_numbers"])
        for acc in extracted["bank_accounts"]:
            if acc not in all_phone_numbers:
                all_bank_accounts.append(acc)

        # 2. Giải mã chuỗi VietQR (nếu có)
        for qr in request.qr_payloads:
            qr_data = VisionService.parse_vietqr_tlv(qr)
            if qr_data.is_valid and qr_data.account_number:
                all_bank_accounts.append(qr_data.account_number)
                bank_name = VisionService.KNOWN_BANKS.get(qr_data.bank_bin or "", "Napas")
                detected_patterns.append(f"Mã VietQR thụ hưởng: {bank_name} - {qr_data.account_number}")

        # 2b. Kiểm tra an toàn URL trong bài đăng (FR-2.7, TC-15)
        from backend.app.services.url_service import UrlService
        from backend.app.services.repositories import OutboxSyncService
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

        # 3. Phân tích ảnh băm tri giác (pHash) kết hợp kho Outbox
        known_scam_hashes = list({"a1b2c3d4e5f60718", "ffff0000aaaa5555", "1234567890abcdef"} | set(OutboxSyncService.KNOWN_SCAM_PHASHES))
        s_i = 0.0
        for h in request.image_hashes:
            p_img, dist, matched = VisionService.evaluate_image_similarity(h, known_scam_hashes)
            if p_img > s_i:
                s_i = p_img
                detected_patterns.append(f"Phát hiện ảnh căn hộ trùng lặp với kho lừa đảo (Hamming distance: {dist})")

        # 4. Phân tích NLP kịch bản thao túng tâm lý & nhãn đòn tâm lý (TC-18, TC-20, TC-34)
        s_p, nlp_patterns, what_if_scenarios = NLPService.analyze_deep_with_gemini_fallback(
            request.content, api_key=settings.GEMINI_API_KEY
        )
        tactics, tactic_score = NLPService.classify_tactics(request.content)
        s_p = max(s_p, url_penalty)
        detected_patterns.extend(nlp_patterns)

        # 5. Tra cứu đồ thị cho tất cả thực thể liên kết (Phone + Bank + Domain + Social)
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

        # 6. Điểm phạt kịch bản/cộng đồng
        s_s = max(40.0 if max_depth > 0 else 0.0, tactic_score * 0.5 if tactics else 0.0)

        # 7. Tính tổng điểm tín nhiệm (kèm quy tắc sàn đòn tâm lý & ghi đè đồ thị <= 3 bước)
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
            message="Thẩm định đa kênh bài đăng hoàn tất"
        )
