import re
import time
from typing import Any, Dict, List, Optional
from backend.app.schemas.verification import (
    EntityType,
    RiskLevel,
    VerifyEntityRequest,
    VerifyPostRequest,
    VerificationResult,
    PenaltyBreakdown,
)
from backend.app.services import score_explanation, what_if_service
from backend.app.services.scoring_service import ScoringService
from backend.app.services.vision_service import VisionService
from backend.app.services.nlp_service import NLPService
from backend.app.services.graph_service import GraphRisk, GraphService
from backend.app.services.bank_account_service import recognize
from backend.app.core.config import settings

class VerificationService:
    OFFICIAL_HOTLINES = {
        "111": "Tổng đài Quốc gia bảo vệ trẻ em",
        "113": "Cảnh sát phản ứng nhanh",
        "114": "Cứu hỏa & cứu nạn cứu hộ",
        "115": "Cấp cứu y tế",
        "0692342593": "Đường dây nóng Bộ Công an",
        "1900545413": "Tổng đài Vietcombank",
        "19009247": "Tổng đài BIDV",
        "1900558868": "Tổng đài VietinBank",
        "1900558818": "Tổng đài Agribank",
        "1800588822": "Tổng đài Techcombank",
        "1900545426": "Tổng đài MBBank",
        "1900545486": "Tổng đài ACB",
        "1900545415": "Tổng đài VPBank",
        "1800585888": "Tổng đài Sacombank",
        "1900585885": "Tổng đài TPBank",
        "1900545441": "Tổng đài MoMo",
        "1900545436": "Tổng đài ZaloPay",
    }

    def __init__(self, graph_service: Optional[GraphService] = None):
        self.graph_service = graph_service or GraphService()

    @staticmethod
    def _normalize_number(e_type: EntityType, value: str) -> str:
        val = value.strip()
        if e_type == EntityType.PHONE:
            digits = re.sub(r"[\s.\-()]", "", val)
            digits = re.sub(r"^(?:\+84|0084|84(?=\d{9,10}$))0?", "0", digits)
            return digits if re.fullmatch(r"(?:0|1[89]00)\d{4,10}", digits) else val
        if e_type == EntityType.BANK_ACCOUNT:
            account = re.sub(r"[\s.\-]", "", val)
            return account if re.fullmatch(r"[A-Za-z0-9]{6,25}", account) else val
        return val

    @staticmethod
    def _incident_of(risk: GraphRisk) -> Optional[str]:
        return risk.path["nodes"][-1]["incident_type"] if risk.path else None

    def _trace_domain(self, domain: str) -> GraphRisk:
        host = domain[4:] if domain.startswith("www.") else domain
        risk = self.graph_service.trace(host)
        return risk if risk.depth else self.graph_service.trace(f"www.{host}")

    def verify_link(
        self,
        raw_url: str,
        simulate_external_failure: bool = False,
        open_seconds: Optional[float] = None,
    ) -> Dict[str, Any]:
        from backend.app.services.url_service import UrlService
        result = UrlService.inspect_url(
            raw_url,
            simulate_external_failure=simulate_external_failure,
            open_seconds=open_seconds,
        )
        official = UrlService.is_whitelisted_domain(result["domain"])
        risk = GraphRisk() if official else self._trace_domain(result["domain"])
        evidence = score_explanation.link_evidence(result)
        if 1 <= risk.depth <= ScoringService.max_hops():
            evidence += score_explanation.graph_evidence(result["domain"], risk)
            evidence += score_explanation.report_evidence(result["domain"], risk)
            result["is_malicious"] = True
            result["threat_type"] = result.get("threat_type") or "REPORTED_LINK"
            result["matched_technique"] = result.get("matched_technique") or "REPORTED_LINK"
            result["url_penalty"] = max(result["url_penalty"], risk.penalty)
        scored = ScoringService.evaluate_url(result["url_penalty"], result["is_malicious"])
        score_explanation.attach_evidence(scored.explanation, {"link": evidence})
        return {
            **result,
            "is_whitelisted": official and not result["is_malicious"],
            "credit_score": scored.score,
            "risk_level": scored.level.value,
            "score_explanation": scored.explanation,
            "what_if_scenarios": what_if_service.complete([], scored.level, "domain"),
            "graph_depth": risk.depth,
            "graph_path": risk.path,
            "graph_note": score_explanation.links_note([risk]),
        }

    def verify_single_entity(
        self, request: VerifyEntityRequest, scenario_kind: Optional[str] = None
    ) -> VerificationResult:
        e_type = request.entity_type
        val = self._normalize_number(e_type, request.entity_value)
        normalized_digits = re.sub(r"[\s.\-()]", "", val)

        risk = self.graph_service.trace(val)
        depth, reason = risk.depth, risk.reason

        s_s = 60.0 if depth > 0 else 0.0

        scored = ScoringService.evaluate(
            s_g=risk.penalty,
            s_p=0.0,
            s_s=s_s,
            s_i=0.0,
            graph_depth=depth,
        )
        level = scored.level
        score_explanation.attach_evidence(
            scored.explanation,
            {
                "graph": score_explanation.graph_evidence(val, risk),
                "community": score_explanation.report_evidence(val, risk),
            },
        )

        is_whitelisted = False
        official_name = self.OFFICIAL_HOTLINES.get(normalized_digits)
        if level == RiskLevel.SAFE and e_type == EntityType.PHONE and official_name:
            is_whitelisted = True

        patterns = [reason] if reason else ([] if not official_name else [f"Danh bạ chính thức: {official_name}"])
        scenarios = what_if_service.complete([], level, scenario_kind or e_type.value, self._incident_of(risk))

        if is_whitelisted:
            msg = f"Đã xác minh thuộc danh mục chính thức ({official_name})."
        elif level == RiskLevel.SAFE:
            msg = "Chưa có dữ liệu vi phạm được ghi nhận trong hệ thống. Vẫn cần cảnh giác và tự xác minh danh tính trước khi giao dịch."
        else:
            msg = "Thẩm định nhanh hoàn tất"

        return VerificationResult(
            success=True,
            entity_type=e_type.value,
            entity_value=val,
            credit_score=scored.score,
            risk_level=level,
            penalties=scored.penalties,
            detected_patterns=patterns,
            what_if_scenarios=scenarios,
            trigger_sos=scored.trigger_sos,
            is_whitelisted=is_whitelisted,
            graph_depth=depth,
            message=msg,
            score_explanation=scored.explanation,
            graph_path=risk.path,
            graph_note=score_explanation.links_note([risk]),
        )

    def verify_post(self, request: VerifyPostRequest, allow_llm: bool = True, open_short_links: bool = True) -> VerificationResult:
        all_phone_numbers = [self._normalize_number(EntityType.PHONE, p) for p in request.phone_numbers]
        all_bank_accounts = [self._normalize_number(EntityType.BANK_ACCOUNT, a) for a in request.bank_accounts]
        detected_patterns = []

        extracted = NLPService.extract_vietnamese_entities(request.content)
        recognized_banks = recognize(request.content, extracted)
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
        from backend.app.services.short_link_service import ShortLinkService
        from backend.app.core.pg_store import SupabasePgStore
        open_seconds = ShortLinkService.BUDGET_SEC if open_short_links else 0.0
        unseen_link = False
        scam_page = None
        url_penalty = 0.0
        has_malicious_url = False
        whitelisted_url_count = 0
        link_evidence: List[str] = []
        unofficial_domains: List[str] = []
        for raw_url in extracted["urls"]:
            try:
                started = time.monotonic()
                u_res = UrlService.inspect_url(raw_url, open_seconds=max(0.0, open_seconds))
                link_evidence += score_explanation.link_evidence(u_res)
                site = u_res["domain"]
                if u_res.get("is_short_link"):
                    open_seconds -= time.monotonic() - started
                    site = u_res["destination_domain"] or site
                    if u_res["destination_domain"] is None:
                        unseen_link = True
                        detected_patterns.append(f"Link rút gọn {u_res['domain']}: chưa xem được trang đích")
                if not UrlService.is_whitelisted_domain(site):
                    unofficial_domains.append(site)
                if u_res["url_penalty"] > url_penalty:
                    url_penalty = float(u_res["url_penalty"])
                if u_res["is_malicious"]:
                    has_malicious_url = True
                    scam_page = site if u_res.get("is_short_link") and u_res["destination_domain"] else scam_page
                    detected_patterns.append(f"Tên miền nguy hiểm: {site} ({u_res['threat_type']})")
                elif UrlService.is_whitelisted_domain(site):
                    whitelisted_url_count += 1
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
        from backend.app.services.text_filter_service import TextFilterService, TextLevel
        ml_res = VietnameseScamMLClassifier.predict(request.content)
        tactics, tactic_score = NLPService.classify_tactics(request.content)
        verdict = TextFilterService.assess(
            request.content,
            tactics,
            urls=extracted["urls"],
            official_urls_only=bool(extracted["urls"]) and whitelisted_url_count == len(extracted["urls"]),
            mode=request.protection_mode,
        )
        text_flagged = verdict.level > TextLevel.NONE or verdict.probability is None
        tactics, tactic_score = verdict.tactics, tactic_score if verdict.tactics else 0.0
        s_p, nlp_patterns, what_if_scenarios = 0.0, [], []
        if text_flagged or verdict.probability >= TextFilterService.THRESHOLDS[request.protection_mode].keyword_floor:
            s_p, nlp_patterns, what_if_scenarios = NLPService.analyze_deep_with_gemini_fallback(
                request.content,
                api_key=settings.GEMINI_API_KEY,
                use_ml=text_flagged,
                allow_llm=allow_llm and (text_flagged or verdict.uncertain),
            )
        if verdict.level > TextLevel.NONE:
            s_p = max(s_p, 100.0 * (verdict.probability or 0.0))
            what_if_scenarios = what_if_scenarios or what_if_service.steps_for("content")
        s_p = max(s_p, url_penalty)
        detected_patterns.extend(verdict.reasons)
        detected_patterns.extend(nlp_patterns)

        worst, worst_kind = GraphRisk(), "content"
        risks = {}
        for kind, values in (
            ("phone_number", all_phone_numbers),
            ("bank_account", all_bank_accounts),
            ("content", extracted["social_profiles"]),
            ("domain", unofficial_domains),
        ):
            for entity in dict.fromkeys(values):
                if entity in risks:
                    continue
                risk = self._trace_domain(entity) if kind == "domain" else self.graph_service.trace(entity)
                risks[entity] = risk
                if risk.penalty > worst.penalty:
                    worst, worst_kind = risk, kind
                    if risk.reason:
                        detected_patterns.append(f"Thực thể {entity}: {risk.reason}")
        max_s_g, max_depth = worst.penalty, worst.depth
        linked = [(entity, risk) for entity, risk in risks.items() if risk.penalty > 0]

        ml_community_signal = (
            float(ml_res["penalty"]) * 0.45
            if (
                text_flagged
                and ml_res["is_scam"]
                and not NLPService.NEGATED_DEPOSIT_RE.search(request.content.lower())
            )
            else 0.0
        )
        s_s = max(
            40.0 if max_depth > 0 else 0.0,
            tactic_score * 0.5 if tactics else 0.0,
            ml_community_signal,
        )

        scored = ScoringService.evaluate(
            s_g=max_s_g,
            s_p=s_p,
            s_s=s_s,
            s_i=s_i,
            tactic_count=max(len(tactics), int(verdict.level)),
            graph_depth=max_depth,
            url_penalty=url_penalty,
        )
        level = scored.level
        phrases = [f"Có câu “{phrase}”" for phrase in NLPService.matched_phrases(request.content, tactics)]
        score_explanation.attach_evidence(
            scored.explanation,
            {
                "graph": [line for entity, risk in linked for line in score_explanation.graph_evidence(entity, risk)],
                "psychology": phrases + verdict.reasons + link_evidence,
                "community": [line for entity, risk in linked for line in score_explanation.report_evidence(entity, risk)]
                or ["Câu chữ giống các tin lừa đảo đã được ghi nhận"],
                "image": ["Ảnh giống ảnh trong tố cáo đã duyệt"],
            },
        )
        if worst_kind == "content" and has_malicious_url:
            worst_kind = "domain"
        what_if_scenarios = what_if_service.complete(what_if_scenarios, level, worst_kind, self._incident_of(worst))

        extracted["phone_numbers"] = sorted(set(all_phone_numbers))
        extracted["bank_accounts"] = sorted(set(all_bank_accounts))

        all_urls_official = bool(extracted["urls"]) and whitelisted_url_count == len(extracted["urls"])
        no_unverified_targets = not extracted["bank_accounts"] and all(
            re.sub(r"[\s.\-()]", "", p) in self.OFFICIAL_HOTLINES for p in extracted["phone_numbers"]
        )
        post_whitelisted = bool(level == RiskLevel.SAFE and all_urls_official and no_unverified_targets)
        if has_malicious_url:
            what = f"link rút gọn dẫn tới trang nguy hiểm {scam_page}" if scam_page else "đường dẫn nguy hiểm"
            post_msg = f"Trong nội dung có {what}. Không mở đường dẫn, không nhập mật khẩu hoặc mã OTP."
        elif post_whitelisted:
            post_msg = "Nội dung trỏ tới cổng thông tin chính thức đã xác minh."
        elif level == RiskLevel.SAFE:
            post_msg = "Chưa ghi nhận dấu hiệu lừa đảo rõ ràng, nhưng vẫn cần cảnh giác trước khi chuyển tiền hoặc cung cấp mã OTP."
        elif max_s_g <= 0 and s_i <= 0 and verdict.level == TextLevel.CLEAR:
            why = f" Dấu hiệu: {'; '.join(verdict.reasons)}." if verdict.reasons else ""
            post_msg = f"Nội dung giống tin lừa đảo.{why} Không chuyển tiền, không đưa mã OTP hay giấy tờ."
        elif max_s_g <= 0 and s_i <= 0 and verdict.level == TextLevel.NOTICE:
            why = f" Dấu hiệu: {'; '.join(verdict.reasons)}." if verdict.reasons else ""
            post_msg = f"Nội dung có dấu hiệu cần kiểm tra lại.{why} Hãy xác minh qua kênh chính thức trước khi làm theo."
        elif unseen_link and max_s_g <= 0 and s_i <= 0:
            post_msg = "Chưa xem được trang mà link rút gọn dẫn tới. Đừng mở link nếu chưa chắc người gửi là ai."
        else:
            post_msg = "Thẩm định đa kênh bài đăng hoàn tất"
        if unseen_link and not has_malicious_url and "link rút gọn" not in post_msg:
            post_msg = f"{post_msg.rstrip('.')}. Chưa xem được trang mà link rút gọn dẫn tới."

        return VerificationResult(
            success=True,
            entity_type="post_content",
            entity_value="post_analysis",
            credit_score=scored.score,
            risk_level=level,
            penalties=scored.penalties,
            detected_patterns=detected_patterns,
            detected_tactics=tactics,
            extracted_entities=extracted,
            recognized_banks=recognized_banks,
            what_if_scenarios=what_if_scenarios,
            trigger_sos=scored.trigger_sos,
            is_whitelisted=post_whitelisted,
            graph_depth=max_depth,
            ml_scam_probability=ml_res["scam_probability"] if verdict.probability is None else verdict.probability,
            ml_category=ml_res["predicted_category"] if text_flagged else "CLEAN",
            message=post_msg,
            score_explanation=scored.explanation,
            graph_path=worst.path,
            graph_note=score_explanation.links_note(risks.values()),
        )
