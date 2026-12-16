import pytest

from backend.app.schemas.verification import RiskLevel
from backend.app.services.scoring_service import ScoringService


def test_perfect_safe_entity():
    score, level, _, trigger_sos = ScoringService.calculate_score(s_g=0, s_p=0, s_s=0, s_i=0)
    assert score == 100.0
    assert level == RiskLevel.SAFE
    assert trigger_sos is False


def test_critical_scam_ring():
    score, level, _, trigger_sos = ScoringService.calculate_score(s_g=100, s_p=100, s_s=100, s_i=100)
    assert score == 0.0
    assert level == RiskLevel.CRITICAL
    assert trigger_sos is True


def test_caution_threshold():
    score, level, _, trigger_sos = ScoringService.calculate_score(s_g=0, s_p=60, s_s=50, s_i=0)
    assert score == 75.0
    assert level == RiskLevel.CAUTION
    assert trigger_sos is False


def test_high_risk_threshold():
    score, level, _, trigger_sos = ScoringService.calculate_score(s_g=80, s_p=80, s_s=0, s_i=0)
    assert score == 48.0
    assert level == RiskLevel.HIGH_RISK
    assert trigger_sos is False


@pytest.mark.parametrize(
    ("s_g", "s_p", "s_s", "s_i", "expected_score", "expected_level", "expected_sos"),
    [
        (50.0, 0.0, 0.0, 0.0, 80.0, RiskLevel.SAFE, False),
        (52.5, 0.0, 0.0, 0.0, 79.0, RiskLevel.CAUTION, False),
        (80.0, 72.0, 0.0, 0.0, 50.0, RiskLevel.CAUTION, False),
        (80.0, 76.0, 0.0, 0.0, 49.0, RiskLevel.HIGH_RISK, False),
        (90.0, 100.0, 70.0, 0.0, 25.0, RiskLevel.HIGH_RISK, False),
        (90.0, 100.0, 75.0, 0.0, 24.0, RiskLevel.CRITICAL, True),
    ],
)
def test_exact_credit_score_boundaries(
    s_g: float,
    s_p: float,
    s_s: float,
    s_i: float,
    expected_score: float,
    expected_level: RiskLevel,
    expected_sos: bool,
):
    score, level, _, trigger_sos = ScoringService.calculate_score(
        s_g=s_g,
        s_p=s_p,
        s_s=s_s,
        s_i=s_i,
        graph_depth=0,
    )
    assert score == expected_score
    assert level == expected_level
    assert trigger_sos is expected_sos
