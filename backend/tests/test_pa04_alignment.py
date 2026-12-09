from backend.app.schemas.verification import RiskLevel
from backend.app.services.nlp_service import NLPService
from backend.app.services.scoring_service import ScoringService
from backend.app.services.graph_service import GraphService


def test_tactic_floor_one_and_multi():
    # TC-20: 1 tactic -> floor CAUTION; >= 2 tactics -> floor HIGH_RISK (never CRITICAL/SOS alone)
    score1, level1, _, sos1 = ScoringService.calculate_score(s_s=10.0, tactic_count=1)
    assert score1 >= 80.0
    assert level1 == RiskLevel.CAUTION
    assert sos1 is False

    score2, level2, _, sos2 = ScoringService.calculate_score(s_s=20.0, tactic_count=2)
    assert score2 >= 80.0
    assert level2 == RiskLevel.HIGH_RISK
    assert sos2 is False


def test_graph_override_within_3_hops_and_ignore_4_hops():
    # TC-24: k <= 3 -> CRITICAL + SOS; k = 4 -> not overridden
    _, level_k3, _, sos_k3 = ScoringService.calculate_score(s_g=50.0, graph_depth=3, max_hops=3)
    assert level_k3 == RiskLevel.CRITICAL
    assert sos_k3 is True

    _, level_k4, _, sos_k4 = ScoringService.calculate_score(s_g=0.0, graph_depth=4, max_hops=3)
    assert level_k4 == RiskLevel.SAFE
    assert sos_k4 is False
    assert GraphService._penalty_from_depth(4) == 0.0


def test_classify_tactics_four_labels_and_combo():
    tactics, s_s = NLPService.classify_tactics(
        "Nhiều người đang hỏi, chuyển cọc giữ phòng ngay trong 15 phút nếu không mất chỗ."
    )
    assert "URGENCY" in tactics
    assert "DEPOSIT" in tactics
    assert s_s == 96.0

    tactics_clean, s_s_clean = NLPService.classify_tactics("Chiều nay mình đi học nhóm ở thư viện.")
    assert tactics_clean == []
    assert s_s_clean == 0.0
