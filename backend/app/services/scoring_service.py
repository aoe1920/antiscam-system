from typing import Optional, Tuple
from backend.app.schemas.verification import RiskLevel, PenaltyBreakdown
from backend.app.services.repositories import ConfigRepository

class ScoringService:
    W_GRAPH = 0.40
    W_PSYCHOLOGY = 0.25
    W_COMMUNITY = 0.20
    W_IMAGE = 0.15
    MAX_CRITICAL_SCORE = 24.9

    @classmethod
    def score_url(cls, url_penalty: float, is_malicious: bool) -> Tuple[float, RiskLevel]:
        score = round(100.0 - max(0.0, min(100.0, float(url_penalty))), 1)
        if is_malicious:
            return min(score, cls.MAX_CRITICAL_SCORE), RiskLevel.CRITICAL
        cfg = ConfigRepository.get_all()
        if score >= float(cfg.get("threshold_safe", 80.0)):
            return score, RiskLevel.SAFE
        if score >= float(cfg.get("threshold_caution", 50.0)):
            return score, RiskLevel.CAUTION
        if score >= float(cfg.get("threshold_high_risk", 25.0)):
            return score, RiskLevel.HIGH_RISK
        return score, RiskLevel.CRITICAL

    @classmethod
    def calculate_score(
        cls,
        s_g: float = 0.0,
        s_p: float = 0.0,
        s_s: float = 0.0,
        s_i: float = 0.0,
        tactic_count: int = 0,
        graph_depth: int = 0,
        max_hops: Optional[int] = None,
        url_penalty: float = 0.0,
    ) -> Tuple[float, RiskLevel, PenaltyBreakdown, bool]:
        cfg = ConfigRepository.get_all()
        w_g = float(cfg.get("w_graph", cls.W_GRAPH))
        w_p = float(cfg.get("w_payment", cls.W_PSYCHOLOGY))
        w_s = float(cfg.get("w_script", cls.W_COMMUNITY))
        w_i = float(cfg.get("w_image", cls.W_IMAGE))
        t_safe = float(cfg.get("threshold_safe", 80.0))
        t_caution = float(cfg.get("threshold_caution", 50.0))
        t_high = float(cfg.get("threshold_high_risk", 25.0))
        hops_limit = int(max_hops if max_hops is not None else cfg.get("graph_max_hops", 3))

        s_g = max(0.0, min(100.0, float(s_g)))
        s_p = max(0.0, min(100.0, float(s_p)))
        s_s = max(0.0, min(100.0, float(s_s)))
        s_i = max(0.0, min(100.0, float(s_i)))

        total_penalty = w_g * s_g + w_p * s_p + w_s * s_s + w_i * s_i
        total_penalty = max(total_penalty, float(url_penalty))
        score = round(max(0.0, 100.0 - min(100.0, total_penalty)), 1)

        if score >= t_safe:
            level = RiskLevel.SAFE
            trigger_sos = False
        elif score >= t_caution:
            level = RiskLevel.CAUTION
            trigger_sos = False
        elif score >= t_high:
            level = RiskLevel.HIGH_RISK
            trigger_sos = False
        else:
            level = RiskLevel.CRITICAL
            trigger_sos = True

        if tactic_count >= 2 and level in (RiskLevel.SAFE, RiskLevel.CAUTION):
            level = RiskLevel.HIGH_RISK
        elif tactic_count == 1 and level == RiskLevel.SAFE:
            level = RiskLevel.CAUTION

        if s_g >= 100.0 or (1 <= graph_depth <= hops_limit):
            if s_g >= 100.0:
                score = min(score, 15.0)
            level = RiskLevel.CRITICAL
            trigger_sos = True

        penalties = PenaltyBreakdown(
            graph_penalty=s_g,
            psychology_penalty=s_p,
            community_penalty=s_s,
            image_penalty=s_i
        )

        return score, level, penalties, trigger_sos
