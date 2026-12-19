import re
import time
from typing import Any, Dict, List, Optional

from backend.app.services.url_service import UrlService


class ReputationService:

    REPORTER_LEDGER: Dict[str, Dict[str, int]] = {}
    SUBMISSION_TIMESTAMPS: Dict[str, List[float]] = {}

    BURST_WINDOW_SEC = 300.0
    BURST_MAX_REPORTS = 4

    @classmethod
    def _ensure_entry(cls, reporter_key: str) -> Dict[str, int]:
        key = (reporter_key or "anonymous").strip() or "anonymous"
        if key not in cls.REPORTER_LEDGER:
            cls.REPORTER_LEDGER[key] = {
                "submitted": 0,
                "approved": 0,
                "rejected": 0,
                "disputed": 0,
                "spam_flagged": 0,
            }
        return cls.REPORTER_LEDGER[key]

    @classmethod
    def get_reputation(
        cls,
        reporter_key: Optional[str],
        is_authenticated: bool = False,
        reports_snapshot: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        key = (reporter_key or "anonymous").strip() or "anonymous"
        entry = dict(cls._ensure_entry(key))

        if reports_snapshot and key != "anonymous":
            snap_approved = 0
            snap_rejected = 0
            snap_disputed = 0
            snap_spam = 0
            snap_total = 0
            for rep in reports_snapshot:
                if rep.get("reporter_id") != key:
                    continue
                snap_total += 1
                st = (rep.get("status") or "").upper()
                if st == "APPROVED":
                    snap_approved += 1
                elif st == "REJECTED":
                    snap_rejected += 1
                elif st == "DISPUTED":
                    snap_disputed += 1
                if rep.get("spam_flagged"):
                    snap_spam += 1
            entry["submitted"] = max(entry["submitted"], snap_total)
            entry["approved"] = max(entry["approved"], snap_approved)
            entry["rejected"] = max(entry["rejected"], snap_rejected)
            entry["disputed"] = max(entry["disputed"], snap_disputed)
            entry["spam_flagged"] = max(entry["spam_flagged"], snap_spam)

        base = 55.0 if (is_authenticated and key != "anonymous") else 42.0
        raw_score = (
            base
            + entry["approved"] * 9.0
            - entry["rejected"] * 15.0
            - entry["disputed"] * 25.0
            - entry["spam_flagged"] * 12.0
        )
        score = round(min(100.0, max(0.0, raw_score)), 1)
        if score >= 75.0:
            tier = "TRUSTED"
        elif score >= 40.0:
            tier = "STANDARD"
        elif score >= 20.0:
            tier = "WATCHLIST"
        else:
            tier = "RESTRICTED"

        return {
            "reporter_id": key,
            "reputation_score": score,
            "trust_tier": tier,
            "stats": entry,
        }

    @classmethod
    def record_moderation_outcome(cls, reporter_key: Optional[str], decision: str) -> None:
        if not reporter_key:
            return
        entry = cls._ensure_entry(reporter_key)
        dec = (decision or "").upper()
        if dec == "APPROVED":
            entry["approved"] += 1
        elif dec == "REJECTED":
            entry["rejected"] += 1
        elif dec in ("DISPUTED", "ACCEPTED"):
            entry["disputed"] += 1

    @classmethod
    def evaluate_report_submission(
        cls,
        reporter_key: str,
        is_authenticated: bool,
        entity_type: str,
        entity_value: str,
        description: str,
        evidence_phash: str,
        existing_reports: List[Dict[str, Any]],
        now_ts: Optional[float] = None,
    ) -> Dict[str, Any]:
        ts = now_ts if now_ts is not None else time.time()
        key = (reporter_key or "anonymous").strip() or "anonymous"
        rep_profile = cls.get_reputation(key, is_authenticated=is_authenticated, reports_snapshot=existing_reports)
        reasons: List[str] = []

        if entity_type == "domain" and UrlService.is_whitelisted_domain(entity_value):
            reasons.append("OFFICIAL_WHITELIST_TARGET: Cố tình tố cáo tên miền ngân hàng/cơ quan chính thống")

        recent = [t for t in cls.SUBMISSION_TIMESTAMPS.get(key, []) if ts - t <= cls.BURST_WINDOW_SEC]
        if len(recent) >= cls.BURST_MAX_REPORTS:
            reasons.append("BURST_RATE_EXCEEDED: Gửi báo cáo dồn dập bất thường trong 5 phút")
        recent.append(ts)
        cls.SUBMISSION_TIMESTAMPS[key] = recent

        same_reporter_dup = any(
            r.get("reporter_id") == key
            and r.get("entity_type") == entity_type
            and r.get("entity_value") == entity_value
            for r in existing_reports[:100]
        )
        if key != "anonymous" and same_reporter_dup:
            reasons.append("DUPLICATE_TARGET_BY_SAME_REPORTER: Báo cáo lặp lại cùng một mục tiêu")

        distinct_targets_same_image = {
            (r.get("entity_type"), r.get("entity_value"))
            for r in existing_reports[:200]
            if r.get("evidence_phash") == evidence_phash and r.get("entity_value") != entity_value
        }
        if len(distinct_targets_same_image) >= 2:
            reasons.append(
                "EVIDENCE_RECYCLING_POISONING: Tái sử dụng cùng một ảnh bằng chứng để tố cáo hàng loạt mục tiêu khác nhau"
            )

        alpha_chars = re.findall(r"[A-Za-zÀ-ỹ]", description or "")
        if len(set(ch.lower() for ch in alpha_chars)) < 4:
            reasons.append("LOW_ENTROPY_DESCRIPTION: Nội dung mô tả thiếu thông tin thực tế")

        if rep_profile["reputation_score"] < 25.0:
            reasons.append("LOW_REPUTATION_REPORTER: Người gửi có lịch sử báo cáo sai sự thật nhiều lần")

        entry = cls._ensure_entry(key)
        entry["submitted"] += 1
        spam_flagged = len(reasons) > 0
        if spam_flagged:
            entry["spam_flagged"] += 1

        updated_profile = cls.get_reputation(key, is_authenticated=is_authenticated, reports_snapshot=existing_reports)
        review_queue = "QUARANTINE_SPAM_REVIEW" if spam_flagged else (
            "PRIORITY_TRUSTED_QUEUE" if updated_profile["trust_tier"] == "TRUSTED" else "STANDARD_MODERATION_QUEUE"
        )
        return {
            "spam_flagged": spam_flagged,
            "spam_reasons": reasons,
            "review_queue": review_queue,
            "reporter_reputation": updated_profile["reputation_score"],
            "reporter_trust_tier": updated_profile["trust_tier"],
        }

    @classmethod
    def evaluate_dispute_verification(
        cls,
        report: Dict[str, Any],
        applicant_phone: str,
        citizen_id: str,
        reason: str,
        citizen_id_front_url: str,
        citizen_id_back_url: str,
        bank_confirmation_url: Optional[str],
        authenticated_phone: Optional[str],
        all_reports: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        checks_passed: List[str] = []
        checks_failed: List[str] = []

        cleaned_cccd = re.sub(r"\s+", "", citizen_id or "")
        if re.fullmatch(r"\d{12}", cleaned_cccd):
            checks_passed.append("VALID_12_DIGIT_CCCD")
        else:
            checks_failed.append("CCCD_NOT_12_DIGITS")

        norm_app_phone = re.sub(r"[\s.\-()]", "", applicant_phone or "")
        if norm_app_phone.startswith("+84"):
            norm_app_phone = "0" + norm_app_phone[3:]

        has_kyc_docs = bool(
            citizen_id_front_url.startswith("https://") and citizen_id_back_url.startswith("https://")
        )
        if has_kyc_docs:
            checks_passed.append("KYC_ID_IMAGES_ATTACHED")
        else:
            checks_failed.append("INVALID_KYC_IMAGE_URLS")

        etype = (report.get("entity_type") or "").lower()
        eval_val = (report.get("entity_value") or "").strip()

        ownership_verified = False
        if etype == "domain" and UrlService.is_whitelisted_domain(eval_val):
            ownership_verified = True
            checks_passed.append("OFFICIAL_WHITELIST_DOMAIN_MATCH")
        elif etype == "phone_number" and authenticated_phone and authenticated_phone == norm_app_phone == eval_val:
            ownership_verified = True
            checks_passed.append("AUTHENTICATED_PHONE_OWNER_MATCH")
        elif etype == "bank_account" and bank_confirmation_url and bank_confirmation_url.startswith("https://"):
            ownership_verified = True
            checks_passed.append("BANK_STATEMENT_CONFIRMATION_ATTACHED")
        else:
            checks_failed.append("OWNERSHIP_PROOF_NEEDS_MANUAL_CHECK")

        corroborating_approved = sum(
            1
            for r in all_reports
            if r.get("entity_type") == etype
            and r.get("entity_value") == eval_val
            and (r.get("status") or "").upper() == "APPROVED"
        )
        low_corroboration = corroborating_approved <= 1
        if low_corroboration:
            checks_passed.append("NO_MULTI_REPORTER_CONSENSUS_AGAINST_APPLICANT")
        else:
            checks_failed.append("MULTIPLE_APPROVED_REPORTS_EXIST")

        report_tainted = bool(
            report.get("spam_flagged")
            or float(report.get("reporter_reputation") or 50.0) < 35.0
            or (etype == "domain" and UrlService.is_whitelisted_domain(eval_val))
        )
        if report_tainted:
            checks_passed.append("SOURCE_REPORT_LOW_TRUST_OR_FLAGGED")

        auto_accept = (
            len(checks_failed) == 0
            and ownership_verified
            and has_kyc_docs
            and low_corroboration
            and (
                report_tainted
                or (etype == "bank_account" and bool(bank_confirmation_url) and authenticated_phone == norm_app_phone)
                or (etype == "phone_number" and authenticated_phone == eval_val)
            )
        )

        confidence = round(
            min(1.0, max(0.0, len(checks_passed) / float(max(1, len(checks_passed) + len(checks_failed))))),
            2,
        )
        return {
            "auto_accepted": auto_accept,
            "verification_tier": "AUTO_VERIFIED_ACCEPTED" if auto_accept else (
                "FAST_TRACK_REVIEW" if (ownership_verified and has_kyc_docs) else "STANDARD_MANUAL_REVIEW"
            ),
            "confidence": confidence,
            "corroborating_approved_reports": corroborating_approved,
            "checks_passed": checks_passed,
            "checks_failed": checks_failed,
        }
