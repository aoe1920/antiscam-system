from dataclasses import dataclass
from typing import Any, Dict, Optional, Tuple
from backend.app.schemas.verification import RiskLevel, PenaltyBreakdown
from backend.app.services import score_explanation
from backend.app.services.repositories import ConfigRepository


@dataclass(frozen=True)
class ScoreResult:
    score: float
    level: RiskLevel
    penalties: PenaltyBreakdown
    trigger_sos: bool
    explanation: Dict[str, Any]


class ScoringService:
    W_GRAPH = 0.40
    W_PSYCHOLOGY = 0.25
    W_COMMUNITY = 0.20
    W_IMAGE = 0.15
    MAX_CRITICAL_SCORE = 24.9
    MAX_REPORTED_SCORE = 15.0

    @classmethod
    def public_config(cls, cfg: Optional[Dict[str, Any]] = None) -> Dict[str, Dict[str, float]]:
        """The numbers behind a result, by the names shown to people. Nothing else in the configuration is public."""
        cfg = ConfigRepository.get_all() if cfg is None else cfg
        return {
            "weights": {
                "graph": float(cfg.get("w_graph", cls.W_GRAPH)),
                "psychology": float(cfg.get("w_payment", cls.W_PSYCHOLOGY)),
                "community": float(cfg.get("w_script", cls.W_COMMUNITY)),
                "image": float(cfg.get("w_image", cls.W_IMAGE)),
            },
            "thresholds": {
                "safe": float(cfg.get("threshold_safe", 80.0)),
                "caution": float(cfg.get("threshold_caution", 50.0)),
                "high_risk": float(cfg.get("threshold_high_risk", 25.0)),
            },
        }

    @staticmethod
    def max_hops() -> int:
        return int(ConfigRepository.get_all().get("graph_max_hops", 3))

    @staticmethod
    def level_of(score: float, thresholds: Dict[str, float]) -> RiskLevel:
        if score >= thresholds["safe"]:
            return RiskLevel.SAFE
        if score >= thresholds["caution"]:
            return RiskLevel.CAUTION
        if score >= thresholds["high_risk"]:
            return RiskLevel.HIGH_RISK
        return RiskLevel.CRITICAL

    @classmethod
    def score_url(cls, url_penalty: float, is_malicious: bool) -> Tuple[float, RiskLevel]:
        result = cls.evaluate_url(url_penalty, is_malicious)
        return result.score, result.level

    @classmethod
    def evaluate_url(cls, url_penalty: float, is_malicious: bool) -> ScoreResult:
        penalty = max(0.0, min(100.0, float(url_penalty)))
        natural = score = round(100.0 - penalty, 1)
        level = cls.level_of(score, cls.public_config()["thresholds"])
        adjustments = []
        if is_malicious:
            score = min(score, cls.MAX_CRITICAL_SCORE)
            if score < natural or level != RiskLevel.CRITICAL:
                adjustments.append(
                    score_explanation.adjustment(
                        "DANGEROUS_LINK",
                        "Đường dẫn đã xác định là nguy hiểm nên luôn xếp mức Nguy hiểm",
                        natural,
                        score,
                        RiskLevel.CRITICAL,
                    )
                )
            level = RiskLevel.CRITICAL
        return ScoreResult(
            score,
            level,
            PenaltyBreakdown(),
            level == RiskLevel.CRITICAL,
            score_explanation.build({"link": penalty}, {"link": 1.0}, natural, score, level, adjustments),
        )

    @classmethod
    def calculate_score(cls, *args: Any, **kwargs: Any) -> Tuple[float, RiskLevel, PenaltyBreakdown, bool]:
        result = cls.evaluate(*args, **kwargs)
        return result.score, result.level, result.penalties, result.trigger_sos

    @classmethod
    def evaluate(
        cls,
        s_g: float = 0.0,
        s_p: float = 0.0,
        s_s: float = 0.0,
        s_i: float = 0.0,
        tactic_count: int = 0,
        graph_depth: int = 0,
        max_hops: Optional[int] = None,
        url_penalty: float = 0.0,
    ) -> ScoreResult:
        cfg = ConfigRepository.get_all()
        config = cls.public_config(cfg)
        weights = config["weights"]
        hops_limit = int(max_hops if max_hops is not None else cfg.get("graph_max_hops", 3))
        penalties = {
            key: max(0.0, min(100.0, float(value)))
            for key, value in (("graph", s_g), ("psychology", s_p), ("community", s_s), ("image", s_i))
        }

        weighted = sum(weights[key] * penalties[key] for key in penalties)
        by_components = score = round(max(0.0, 100.0 - min(100.0, weighted)), 1)
        adjustments = []
        if url_penalty > weighted:
            score = round(max(0.0, 100.0 - min(100.0, float(url_penalty))), 1)
            level = cls.level_of(score, config["thresholds"])
            if score < by_components:
                adjustments.append(
                    score_explanation.adjustment(
                        "LINK_IN_CONTENT",
                        "Trong nội dung có đường dẫn đáng ngờ nên điểm tính theo đường dẫn",
                        by_components,
                        score,
                        level,
                    )
                )
        level = cls.level_of(score, config["thresholds"])

        raised = level
        if tactic_count >= 2 and level in (RiskLevel.SAFE, RiskLevel.CAUTION):
            raised = RiskLevel.HIGH_RISK
        elif tactic_count == 1 and level == RiskLevel.SAFE:
            raised = RiskLevel.CAUTION
        if raised != level:
            level = raised
            adjustments.append(
                score_explanation.adjustment(
                    "SCAM_TACTICS",
                    f"Câu chữ có dấu hiệu lừa đảo nên mức cảnh báo được nâng lên {score_explanation.LEVEL_NAMES[level]}",
                    score,
                    score,
                    level,
                )
            )

        trigger_sos = level == RiskLevel.CRITICAL
        reported = penalties["graph"] >= 100.0
        if reported or 1 <= graph_depth <= hops_limit:
            before, score = score, min(score, cls.MAX_REPORTED_SCORE) if reported else score
            if score < before or level != RiskLevel.CRITICAL:
                adjustments.append(
                    score_explanation.adjustment(
                        "REPORTED" if reported else "LINKED_TO_REPORT",
                        (
                            "Bị nêu trực tiếp trong tố cáo đã duyệt nên luôn xếp mức Nguy hiểm"
                            if reported
                            else f"Chỉ cách tố cáo đã duyệt {graph_depth} bước nên luôn xếp mức Nguy hiểm"
                        ),
                        before,
                        score,
                        RiskLevel.CRITICAL,
                    )
                )
            level = RiskLevel.CRITICAL
            trigger_sos = True

        return ScoreResult(
            score,
            level,
            PenaltyBreakdown(**{f"{key}_penalty": value for key, value in penalties.items()}),
            trigger_sos,
            score_explanation.build(penalties, weights, by_components, score, level, adjustments),
        )
