from typing import Tuple
from backend.app.schemas.verification import RiskLevel, PenaltyBreakdown

class ScoringService:
    W_GRAPH = 0.40
    W_PSYCHOLOGY = 0.25
    W_COMMUNITY = 0.20
    W_IMAGE = 0.15

    @classmethod
    def calculate_score(
        cls,
        s_g: float = 0.0,
        s_p: float = 0.0,
        s_s: float = 0.0,
        s_i: float = 0.0,
        tactic_count: int = 0,
        graph_depth: int = 0,
        max_hops: int = 3,
    ) -> Tuple[float, RiskLevel, PenaltyBreakdown, bool]:
        """
        Tính toán điểm tín nhiệm dựa trên 4 chiều trọng số:
        P = w_g * s_g + w_p * s_p + w_s * s_s + w_i * s_i
        Score = 100 - P
        Áp dụng quy tắc sàn nhãn theo số đòn tâm lý (TC-20) và ghi đè đồ thị k <= max_hops (TC-24).
        """
        s_g = max(0.0, min(100.0, float(s_g)))
        s_p = max(0.0, min(100.0, float(s_p)))
        s_s = max(0.0, min(100.0, float(s_s)))
        s_i = max(0.0, min(100.0, float(s_i)))

        total_penalty = (
            cls.W_GRAPH * s_g +
            cls.W_PSYCHOLOGY * s_p +
            cls.W_COMMUNITY * s_s +
            cls.W_IMAGE * s_i
        )

        score = round(max(0.0, 100.0 - min(100.0, total_penalty)), 1)

        # Bước 1: Ánh xạ ngưỡng 80 / 50 / 25
        if score >= 80.0:
            level = RiskLevel.SAFE
            trigger_sos = False
        elif score >= 50.0:
            level = RiskLevel.CAUTION
            trigger_sos = False
        elif score >= 25.0:
            level = RiskLevel.HIGH_RISK
            trigger_sos = False
        else:
            level = RiskLevel.CRITICAL
            trigger_sos = True

        # Bước 2: Quy tắc sàn nhãn theo số đòn tâm lý (không tự đẩy lên CRITICAL hoặc SOS)
        if tactic_count >= 2 and level in (RiskLevel.SAFE, RiskLevel.CAUTION):
            level = RiskLevel.HIGH_RISK
        elif tactic_count == 1 and level == RiskLevel.SAFE:
            level = RiskLevel.CAUTION

        # Bước 3: Quy tắc ghi đè đồ thị (s_g == 100 hoặc liên kết 1..max_hops bước)
        if s_g >= 100.0 or (1 <= graph_depth <= max_hops):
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
