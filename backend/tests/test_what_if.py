import json
import urllib.request
from contextlib import nullcontext
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.schemas.verification import RiskLevel, VerifyPostRequest
from backend.app.services import what_if_service
from backend.app.services.audio_service import AudioService
from backend.app.services.graph_service import GraphService
from backend.app.services.nlp_service import NLPService
from backend.app.services.text_filter_service import TextFilterService, TextLevel, TextVerdict
from backend.app.services.verification_service import VerificationService

client = TestClient(app)

PHONE, ACCOUNT = "0900000801", "190000000801"
QR = f"https://img.vietqr.io/image/970422-{ACCOUNT}-compact2.png"
DEPOSIT = "Chuyển cọc gấp để giữ phòng, nhiều người đang hỏi lắm em ơi"


@pytest.fixture(autouse=True)
def reported(monkeypatch):
    monkeypatch.setattr(GraphService, "OFFLINE_REGISTRY", {})
    GraphService.register_offline(PHONE, 1, "Báo cáo đã duyệt")
    GraphService.register_offline(ACCOUNT, 2, "Báo cáo đã duyệt")


def _post(path, body):
    return client.post(f"/api/v1{path}", json=body).json()["data"]


CHECKS = {
    "phone": (lambda: _post("/verify/entity", {"entity_type": "phone_number", "value": PHONE}), "gọi"),
    "account": (lambda: _post("/verify/entity", {"entity_type": "bank_account", "value": ACCOUNT}), "chuyển"),
    "vietqr": (lambda: _post("/verify/vietqr", {"qr_payload": QR})["account_verification"], "chuyển"),
    "link": (lambda: _post("/verify/url", {"url": "https://vietcombank-xacthuc.top"}), "trang giả"),
    "message": (lambda: _post("/verify/post", {"content": DEPOSIT}), "cọc"),
    "message with a reported number": (lambda: _post("/verify/post", {"content": f"Alo {PHONE} nhé"}), "gọi"),
    "message with a dangerous link": (
        lambda: _post("/verify/post", {"content": "Xem https://vietcombank-xacthuc.top"}),
        "trang giả",
    ),
}


@pytest.mark.parametrize("name", CHECKS)
def test_a_risky_result_has_three_steps_in_order_that_fit_what_was_checked(name):
    check, topic = CHECKS[name]
    result = check()
    assert result["risk_level"] in ("HIGH_RISK", "CRITICAL")
    steps = result["what_if_scenarios"]
    assert len(steps) >= 3
    assert [step.split(":")[0] for step in steps] == [f"Bước {n}" for n in range(1, len(steps) + 1)]
    assert topic in " ".join(steps).lower()


@pytest.mark.parametrize(
    "path, body",
    [
        ("/verify/entity", {"entity_type": "phone_number", "value": "0900000899"}),
        ("/verify/entity", {"entity_type": "phone_number", "value": "1900545413"}),
        ("/verify/url", {"url": "https://vietcombank.com.vn"}),
        ("/verify/post", {"content": "Tối nay nhà mình ăn cơm lúc 7 giờ"}),
    ],
)
def test_a_safe_result_has_no_scenario(path, body):
    result = _post(path, body)
    assert (result["risk_level"], result["what_if_scenarios"]) == ("SAFE", [])


@pytest.mark.parametrize("kind", what_if_service.STEPS)
@pytest.mark.parametrize("level", [RiskLevel.HIGH_RISK, RiskLevel.CRITICAL])
@pytest.mark.parametrize("given", [[], ["Một câu"], ["Một câu", "Hai câu"]])
def test_short_scenarios_are_replaced_by_the_rules(kind, level, given):
    assert what_if_service.complete(given, level, kind) == what_if_service.steps_for(kind)
    assert len(what_if_service.steps_for(kind)) == 3


def test_the_first_step_follows_the_kind_of_report():
    assert "công an" in what_if_service.steps_for("phone_number", "AUTHORITY_IMPERSONATION")[0]
    assert "nhiệm vụ" in what_if_service.steps_for("bank_account", "TASK_SCAM")[0]


@pytest.mark.parametrize("answer", ["not json", '{"is_scam": true, "risk_score": 90, "what_if": ["Bước 1: a"]}', None])
def test_three_steps_come_back_whatever_the_outside_service_answers(monkeypatch, answer):
    asked = []

    def _open(request, timeout):
        asked.append(timeout)
        if answer is None:
            raise TimeoutError("quota")
        body = {"candidates": [{"content": {"parts": [{"text": answer}]}}]}
        return nullcontext(SimpleNamespace(read=lambda: json.dumps(body).encode()))

    monkeypatch.setattr(urllib.request, "urlopen", _open)
    monkeypatch.setattr(NLPService, "_next_gemini_keys", classmethod(lambda cls, key="": ["khoa-thu"]))
    monkeypatch.setattr(
        NLPService, "analyze_text_manipulation", classmethod(lambda cls, text, use_ml=True: (0.0, [], []))
    )
    result = VerificationService().verify_post(VerifyPostRequest(content=DEPOSIT))
    assert asked
    assert result.risk_level in (RiskLevel.HIGH_RISK, RiskLevel.CRITICAL)
    assert len(result.what_if_scenarios) == 3


def test_checking_a_call_never_waits_for_the_outside_service(monkeypatch):
    def _refuse(*_, **__):
        raise AssertionError("no outside call while a phone is ringing")

    monkeypatch.setattr(urllib.request, "urlopen", _refuse)
    monkeypatch.setattr(NLPService, "_next_gemini_keys", classmethod(lambda cls, key="": _refuse()))
    result = _post("/verify/entity", {"entity_type": "phone_number", "value": PHONE})
    assert len(result["what_if_scenarios"]) == 3

    seen = []
    original = VerificationService.verify_post

    def _watch(self, request, allow_llm=True, open_short_links=True):
        seen.append(allow_llm)
        return original(self, request, allow_llm=allow_llm, open_short_links=open_short_links)

    monkeypatch.setattr(VerificationService, "verify_post", _watch)
    spoken = "Tôi là cán bộ công an, anh phải chuyển tiền ngay vào tài khoản tạm giữ và không được nói với ai"
    analysis = client.post("/api/v1/verify/audio", json={"transcript_text": spoken, "is_realtime_call": True}).json()["data"]
    assert seen == [False]
    assert len(analysis["verification"]["what_if_scenarios"]) >= 3


def test_a_forced_call_gets_the_call_scenario(monkeypatch):
    spoken = "Anh mở máy cho em xem màn hình rồi đọc mã cho em, đừng nói với ai"
    monkeypatch.setattr(AudioService, "evaluate_vishing_coercion", classmethod(lambda cls, text: ["SECRECY_ISOLATION"]))
    quiet = TextVerdict(level=TextLevel.NONE, probability=0.0)
    monkeypatch.setattr(TextFilterService, "assess", classmethod(lambda cls, *_, **__: quiet))
    result = AudioService.analyze_audio_or_stream(transcript_text=spoken, is_realtime_call=True)["verification"]
    assert (result["risk_level"], result["credit_score"]) == ("HIGH_RISK", 48.0)
    assert result["what_if_scenarios"] == what_if_service.steps_for("phone_number")
    assert result["score_explanation"]["final_score"] == 48.0
    assert result["score_explanation"]["adjustments"][-1]["code"] == "CALL_COERCION"
