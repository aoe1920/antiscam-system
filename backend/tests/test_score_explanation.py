import itertools
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.audio_service import AudioService
from backend.app.services.graph_service import GraphService
from backend.app.services.nlp_service import NLPService
from backend.app.services.repositories import ConfigRepository
from backend.app.services.scoring_service import ScoringService

client = TestClient(app)

PHONE, ACCOUNT, NEIGHBOUR = "0900000701", "190000000701", "190000000702"
QR = "https://img.vietqr.io/image/970422-{}-compact2.png"


@pytest.fixture(autouse=True)
def registry(monkeypatch):
    def _entry(value, depth, count=None):
        nodes = [{"type": "BankAccount" if value.startswith("19") else "PhoneNumber", "value": value}]
        nodes += [{"type": "PhoneNumber", "value": PHONE}] * (depth - 1)
        nodes += [{"type": "ScamReport", "incident_type": "DEPOSIT_SCAM"}]
        path = GraphService.build_path(nodes, ["SHARED_CONTACT"] * (depth - 1) + ["TARGETS_PHONE"])
        return {
            "depth": depth,
            "penalty": GraphService.DEPTH_PENALTY[depth],
            "reason": "Báo cáo đã duyệt",
            "path": path,
            "report_count": count,
        }

    entries = {PHONE: _entry(PHONE, 1, 3), ACCOUNT: _entry(ACCOUNT, 1, 1), NEIGHBOUR: _entry(NEIGHBOUR, 2)}
    monkeypatch.setattr(GraphService, "OFFLINE_REGISTRY", entries)
    monkeypatch.setattr(ConfigRepository, "CONFIGS", dict(ConfigRepository.CONFIGS))


def _post(path, body):
    res = client.post(f"/api/v1{path}", json=body)
    assert res.status_code == 200
    return res.json()["data"]


def _entity(kind, value):
    return _post("/verify/entity", {"entity_type": kind, "value": value})


def _adds_up(explanation, score, level):
    taken = sum(c["deduction"] for c in explanation["components"]) + sum(a["deduction"] for a in explanation["adjustments"])
    assert round(explanation["base_score"] - taken, 1) == explanation["final_score"] == score
    assert explanation["risk_level"] == level
    for component in explanation["components"]:
        assert abs(component["deduction"] - component["weight"] * component["penalty"]) < 0.1001
        assert bool(component["evidence"]) == (component["penalty"] > 0), component
    for item in explanation["adjustments"]:
        assert item["label"]


def _evidence(explanation, key):
    return next(c["evidence"] for c in explanation["components"] if c["key"] == key)


CHECKS = {
    "phone": lambda: _entity("phone_number", PHONE),
    "clean phone": lambda: _entity("phone_number", "0900000799"),
    "account": lambda: _entity("bank_account", ACCOUNT),
    "account two steps away": lambda: _entity("bank_account", NEIGHBOUR),
    "official number": lambda: _entity("phone_number", "1900545413"),
    "fake link": lambda: _post("/verify/url", {"url": "https://vietcombank-xacthuc.top"}),
    "odd link": lambda: _post("/verify/url", {"url": "https://nha-tro-kiem-thu.xyz"}),
    "official link": lambda: _post("/verify/url", {"url": "https://vietcombank.com.vn"}),
    "vietqr": lambda: _post("/verify/vietqr", {"qr_payload": QR.format(ACCOUNT)})["account_verification"],
    "clean vietqr": lambda: _post("/verify/vietqr", {"qr_payload": QR.format("190000000799")})["account_verification"],
    "deposit message": lambda: _post("/verify/post", {"content": "Chuyển cọc gấp để giữ phòng, nhiều người đang hỏi lắm em ơi"}),
    "message with number": lambda: _post("/verify/post", {"content": f"Gọi {PHONE} để nhận phòng"}),
    "message with link": lambda: _post("/verify/post", {"content": "Xem https://vietcombank-xacthuc.top nhé"}),
    "message with odd link": lambda: _post("/verify/post", {"content": "Xem https://nha-tro-kiem-thu.xyz nhé"}),
    "ordinary message": lambda: _post("/verify/post", {"content": "Tối nay nhà mình ăn cơm lúc 7 giờ"}),
    "message through the entity check": lambda: _post(
        "/verify/entity", {"entity_type": "phone_number", "value": PHONE, "content_text": "Chuyển cọc ngay hôm nay"}
    ),
}


@pytest.mark.parametrize("name", CHECKS)
def test_every_check_explains_its_score(name):
    result = CHECKS[name]()
    _adds_up(result["score_explanation"], result["credit_score"], result["risk_level"])


def test_any_mix_of_penalties_adds_up_to_the_final_score():
    values = (0, 12.3, 33.3, 47.7, 80, 100)
    for s_g, s_p, s_s, s_i in itertools.product(values, repeat=4):
        for url_penalty, tactics, depth in ((0, 0, 0), (45, 1, 0), (95, 2, 2)):
            r = ScoringService.evaluate(s_g, s_p, s_s, s_i, tactics, depth, url_penalty=url_penalty)
            explanation = r.explanation
            taken = sum(x["deduction"] for x in explanation["components"] + explanation["adjustments"])
            assert round(100 - taken, 1) == explanation["final_score"] == r.score
            assert explanation["risk_level"] == r.level.value
            by_score = ScoringService.level_of(r.score, ScoringService.public_config()["thresholds"])
            assert r.level == by_score or explanation["adjustments"][-1]["risk_level"] == r.level.value


def test_the_explanation_uses_the_weights_in_force():
    ConfigRepository.CONFIGS.update(w_graph=0.1, w_payment=0.2, w_script=0.3, w_image=0.4)
    explanation = _entity("bank_account", NEIGHBOUR)["score_explanation"]
    assert [c["weight"] for c in explanation["components"]] == [0.1, 0.2, 0.3, 0.4]
    assert [c["deduction"] for c in explanation["components"]] == [8.0, 0.0, 18.0, 0.0]
    assert explanation["final_score"] == 74.0


def test_a_score_lowered_by_a_rule_says_which_rule():
    direct = _entity("phone_number", PHONE)["score_explanation"]["adjustments"]
    assert [(a["code"], a["deduction"], a["risk_level"]) for a in direct] == [("REPORTED", 33.0, "CRITICAL")]
    near = _entity("bank_account", NEIGHBOUR)["score_explanation"]["adjustments"]
    assert [(a["code"], a["deduction"], a["risk_level"]) for a in near] == [("LINKED_TO_REPORT", 0.0, "CRITICAL")]
    assert "2 bước" in near[0]["label"]
    link = CHECKS["message with link"]()["score_explanation"]["adjustments"]
    assert link[0]["code"] == "LINK_IN_CONTENT" and link[0]["deduction"] > 0


def test_evidence_names_the_words_the_brand_the_path_and_the_reports():
    direct = _entity("phone_number", PHONE)["score_explanation"]
    assert _evidence(direct, "graph") == [f"{PHONE} bị nêu trong tố cáo đã duyệt (Lừa cọc)"]
    assert _evidence(direct, "community") == [f"3 tố cáo đã duyệt nêu {PHONE}"]
    near = _entity("bank_account", NEIGHBOUR)["score_explanation"]
    assert _evidence(near, "graph") == [f"Cách tố cáo đã duyệt 2 bước: {NEIGHBOUR} → {PHONE} → Tố cáo đã duyệt"]

    fake = CHECKS["fake link"]()["score_explanation"]
    assert _evidence(fake, "link")[0].lower() == "tên miền vietcombank-xacthuc.top giả danh vietcombank"
    message = CHECKS["deposit message"]()["score_explanation"]
    assert "Có câu “Chuyển cọc gấp”" in _evidence(message, "psychology")


def test_caught_words_are_shown_once_and_without_negated_ones():
    text = "Không cần đóng phí gì cả. Đặt cọc giữ phòng, đặt cọc ngay"
    assert NLPService.matched_phrases(text, ["DEPOSIT"]) == ["Đặt cọc", "cọc giữ phòng", "đặt cọc"]
    assert NLPService.matched_phrases(text, []) == []


def test_a_voice_result_explains_what_was_lowered(monkeypatch):
    monkeypatch.setattr(
        AudioService,
        "inspect_wav_acoustics",
        classmethod(lambda cls, audio: {"is_wav": True, "duration_sec": 3.0, "acoustic_cues": ["Giọng đều bất thường"]}),
    )
    analysis = AudioService.analyze_audio_or_stream(b"x", transcript_text="Con khỏe, chiều con về")
    result = analysis["verification"]
    assert result["score_explanation"]["adjustments"][-1]["code"] == "SYNTHETIC_VOICE"
    _adds_up(result["score_explanation"], result["credit_score"], result["risk_level"])


def test_the_fields_the_released_app_reads_keep_their_names_and_types():
    models = (
        Path(__file__).resolve().parents[2]
        / "mobile/app/src/main/java/vn/edu/hcmus/smartguard/data/remote/Models.kt"
    ).read_text(encoding="utf-8")
    fields = models.split("data class VerificationDto(")[1].split("\n)")[0]
    kinds = {
        "String": str,
        "Double": float,
        "Int": int,
        "Boolean": bool,
        "List": list,
        "Penalty": dict,
        "Extracted": dict,
        "ScoreExplanation": dict,
        "GraphPath": dict,
    }
    result = _entity("phone_number", PHONE)
    assert fields.count("val ") >= 13
    for line in fields.splitlines():
        if "val " in line:
            name, kind = line.split("val ")[1].split(":", 1)
            stripped = kind.strip()
            expected = next(python for kotlin, python in kinds.items() if stripped.startswith(kotlin))
            if "? = null" in stripped and name not in result:
                continue
            if "? = null" in stripped and result[name] is None:
                continue
            assert isinstance(result[name], expected), name
