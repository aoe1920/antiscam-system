"""The lines a person can add up to get from 100 to the final score.

Every number comes from ScoringService, so web and app only display them.
"""

import math
from typing import Any, Dict, Iterable, List, Optional

from backend.app.schemas.verification import RiskLevel
from backend.app.services.graph_service import GraphRisk

BASE_SCORE = 100.0
MAX_EVIDENCE = 5

COMPONENT_LABELS = {
    "graph": "Liên kết đồ thị",
    "psychology": "Kịch bản thao túng",
    "community": "Báo cáo cộng đồng",
    "image": "Ảnh trùng lặp",
    "link": "Đường dẫn",
}
LEVEL_NAMES = {
    RiskLevel.SAFE: "An toàn",
    RiskLevel.CAUTION: "Thận trọng",
    RiskLevel.HIGH_RISK: "Nguy cơ cao",
    RiskLevel.CRITICAL: "Nguy hiểm",
}
LINKS_UNAVAILABLE = (
    "Hiện chưa xem được các mối liên kết với tố cáo khác. Kết quả này chỉ dựa trên danh sách đã bị tố cáo."
)
THREATS = {
    "FAKE_BANK": "giả mạo ngân hàng hoặc ví điện tử",
    "PHISHING": "dụ nhập thông tin cá nhân",
    "SOCIAL_ENGINEERING": "dụ nhập thông tin cá nhân",
    "MALWARE": "phát tán phần mềm độc hại",
    "UNWANTED_SOFTWARE": "phát tán phần mềm độc hại",
    "MALWARE_APK_DROP": "dụ cài ứng dụng ngoài kho chính thức",
}


def _tenths(value: float) -> int:
    return round(value * 10)


def _shares(raw: Dict[str, float], total: float) -> Dict[str, float]:
    """Rounds each deduction to 0.1 so that they still add up to the rounded total."""
    shares = {key: math.floor(value * 10 + 1e-9) for key, value in raw.items()}
    missing = _tenths(total) - sum(shares.values())
    for key in sorted(raw, key=lambda name: raw[name] * 10 - shares[name], reverse=True)[: max(0, missing)]:
        shares[key] += 1
    return {key: share / 10 for key, share in shares.items()}


def build(
    penalties: Dict[str, float],
    weights: Dict[str, float],
    component_score: float,
    final_score: float,
    level: RiskLevel,
    adjustments: List[Dict[str, Any]],
) -> Dict[str, Any]:
    deductions = _shares({key: weights[key] * penalties[key] for key in penalties}, BASE_SCORE - component_score)
    return {
        "base_score": BASE_SCORE,
        "components": [
            {
                "key": key,
                "label": COMPONENT_LABELS[key],
                "penalty": round(penalties[key], 1),
                "weight": weights[key],
                "deduction": deductions[key],
                "evidence": [],
            }
            for key in penalties
        ],
        "adjustments": adjustments,
        "final_score": final_score,
        "risk_level": level.value,
    }


def adjustment(code: str, label: str, before: float, after: float, level: RiskLevel) -> Dict[str, Any]:
    """Why the score or the level is not what the components alone give."""
    return {
        "code": code,
        "label": label,
        "deduction": (_tenths(before) - _tenths(after)) / 10,
        "risk_level": level.value,
    }


def adjust(explanation: Dict[str, Any], code: str, label: str, after: float, level: RiskLevel) -> None:
    before = explanation["final_score"]
    explanation["adjustments"].append(adjustment(code, label, before, after, level))
    explanation["final_score"] = after
    explanation["risk_level"] = level.value


def attach_evidence(explanation: Dict[str, Any], evidence: Dict[str, Iterable[str]]) -> None:
    for component in explanation["components"]:
        if component["penalty"] > 0:
            component["evidence"] = list(dict.fromkeys(evidence.get(component["key"], ())))[:MAX_EVIDENCE]


def graph_evidence(value: str, risk: GraphRisk) -> List[str]:
    if risk.path is None:
        return [f"{value} nằm trong danh sách đã bị tố cáo"] if risk.depth == 1 else (
            [f"{value} cách tố cáo đã duyệt {risk.depth} bước"] if risk.depth else []
        )
    if risk.depth == 1:
        incident = risk.path["nodes"][-1]["incident_label"]
        return [f"{value} bị nêu trong tố cáo đã duyệt" + (f" ({incident})" if incident else "")]
    trail = " → ".join(node["label"] for node in risk.path["nodes"])
    return [f"Cách tố cáo đã duyệt {risk.depth} bước: {trail}"]


def report_evidence(value: str, risk: GraphRisk) -> List[str]:
    if risk.depth == 1 and risk.report_count:
        return [f"{risk.report_count} tố cáo đã duyệt nêu {value}"]
    return [f"{value} có liên hệ với tố cáo của cộng đồng"] if risk.depth else []


def link_evidence(result: Dict[str, Any]) -> List[str]:
    domain, technique = result["domain"], result.get("matched_technique")
    if not result["url_penalty"]:
        return []
    if result.get("target_brand"):
        return [f"Tên miền {domain} giả danh {result['target_brand']}"]
    if technique == "BLACKLIST_DB":
        return [f"{domain} nằm trong danh sách trang lừa đảo đã ghi nhận"]
    if technique == "SUSPICIOUS_TLD":
        return [f"Đuôi tên miền .{domain.rsplit('.', 1)[-1]} thường gặp ở trang lừa đảo"]
    threat = THREATS.get(result.get("threat_type") or "")
    return [f"Đường dẫn {domain} có dấu hiệu {threat}"] if threat else []


def links_note(risks: Iterable[GraphRisk]) -> Optional[str]:
    return None if all(risk.links_checked for risk in risks) else LINKS_UNAVAILABLE
