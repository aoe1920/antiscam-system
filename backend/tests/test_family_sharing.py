import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import family_code_service as codes
from backend.app.services import family_service as family_module
from backend.app.services import fcm_service
from backend.app.services.family_service import family_service
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.repositories import LookupRepository
from backend.app.services.web_push_service import WebPushService

client = TestClient(app)

ANNA, BA, CON, OTHER = "0900000601", "0900000602", "0900000603", "0900000604"


@pytest.fixture(autouse=True)
def clean_state():
    def reset():
        memory = family_service.memory
        for store in (memory.families, memory.members, memory.mutes, memory.history_grants, memory.codes):
            store.clear()
        FcmAdapter.DEVICE_REGISTRY.clear()
        WebPushService.MEMORY.clear()

    history = list(LookupRepository.HISTORY)
    reset()
    yield
    reset()
    LookupRepository.HISTORY[:] = history


@pytest.fixture
def pushed(monkeypatch):
    sent = []
    monkeypatch.setattr(FcmAdapter, "_firebase", classmethod(lambda cls: object()))
    monkeypatch.setattr(fcm_service.messaging, "send", lambda message, app=None: sent.append(message) or "id")
    return sent


def _bearer(phone, role="user"):
    return {"Authorization": f"Bearer {create_access_token({'sub': f'u-{phone}', 'phone': phone, 'role': role})}"}


def _post(path, phone, headers=None, **body):
    return client.post(f"/api/v1/family/{path}", json={"phone": phone, **body}, headers=_bearer(phone) if headers is None else headers)


def _done(res):
    assert res.status_code == 200, res.text
    return res.json()["data"]


def _code(res):
    return res.status_code, res.json()["detail"]["code"]


def _view(phone):
    return _done(client.get("/api/v1/family", params={"phone": phone}, headers=_bearer(phone)))


def _join(owner, *members):
    for member in members:
        family_id = _done(_post("invite", owner, member_phone=member))["family_id"]
        _done(_post("respond", member, family_id=family_id, accept=True))


def _my_code(phone):
    return _done(_post("my-code", phone))["code"]


def _scan(phone, code):
    return _post("invite-by-code", phone, code=code)


def _share(owner, viewer, allowed=True, **kwargs):
    return _post("history-access", owner, member_phone=viewer, allowed=allowed, **kwargs)


def _history(viewer, member, headers=None):
    params = {"phone": viewer, "member_phone": member}
    return client.get("/api/v1/family/history", params=params, headers=_bearer(viewer) if headers is None else headers)


def test_scanning_a_code_sends_an_invitation_that_still_has_to_be_accepted():
    data = _done(_scan(ANNA, _my_code(BA)))
    assert data["member_phone"] == BA
    assert _view(BA)["family"] is None
    assert [i["invited_by_phone"] for i in _view(BA)["invites"]] == [ANNA]
    _done(_post("respond", BA, family_id=data["family_id"], accept=True))
    assert {m["phone"]: m["status"] for m in _view(ANNA)["family"]["members"]} == {ANNA: "active", BA: "active"}


def test_a_code_says_nothing_about_its_owner_and_lasts_ten_minutes():
    data = _done(_post("my-code", BA))
    assert data["expires_in_sec"] == 600
    assert BA not in str(data) and BA[1:] not in str(data)
    assert _my_code(BA) != data["code"]
    assert codes.check_code(data["code"]) == data["code"]
    made_at = int(data["code"].split(".")[2]) - 600
    assert codes.check_code(data["code"], now=made_at + 599)
    with pytest.raises(codes.ExpiredCode):
        codes.check_code(data["code"], now=made_at + 600)


def test_the_drawing_reads_back_as_the_code():
    data = _done(_post("my-code", BA))
    cells = np.array([[0 if c == "1" else 255 for c in row] for row in data["qr"]], dtype=np.uint8)
    assert cells.shape[0] == cells.shape[1]
    picture = cv2.copyMakeBorder(np.kron(cells, np.ones((8, 8), dtype=np.uint8)), 32, 32, 32, 32, cv2.BORDER_CONSTANT, value=255)
    assert cv2.QRCodeDetector().detectAndDecode(picture)[0] == data["code"]


def test_a_code_works_once():
    code = _my_code(BA)
    _done(_scan(ANNA, code))
    assert _code(_scan(CON, code)) == (409, "INVITE_CODE_USED")


def test_a_scan_that_fails_does_not_use_the_code_up():
    _join(OTHER, CON)
    code = _my_code(BA)
    assert _code(_scan(CON, code)) == (403, "FAMILY_OWNER_ONLY")
    _done(_scan(ANNA, code))


def test_every_problem_with_a_code_has_its_own_answer(monkeypatch):
    _join(ANNA, BA)
    code = _my_code(CON)
    head, nonce, expires_at, signature = code.split(".")
    later = f"{head}.{nonce}.{int(expires_at) + 600}.{signature}"
    answers = {
        "own": _scan(CON, _my_code(CON)),
        "member": _scan(ANNA, _my_code(BA)),
        "strange": _scan(ANNA, "https://example.com"),
        "edited": _scan(ANNA, later),
    }
    monkeypatch.setattr(codes, "CODE_TTL_SEC", -1)
    answers["expired"] = _scan(ANNA, _my_code(CON))
    assert {name: _code(res) for name, res in answers.items()} == {
        "own": (400, "CANNOT_INVITE_SELF"),
        "member": (409, "ALREADY_MEMBER"),
        "strange": (400, "INVITE_CODE_INVALID"),
        "edited": (400, "INVITE_CODE_INVALID"),
        "expired": (410, "INVITE_CODE_EXPIRED"),
    }
    messages = [res.json()["detail"]["message"] for res in answers.values()]
    assert len(set(messages)) == 4


@pytest.mark.parametrize("path, body", [("my-code", {}), ("invite-by-code", {"code": "x"}), ("history-access", {"member_phone": CON, "allowed": True})])
def test_codes_and_sharing_need_the_owners_own_token(path, body):
    assert _post(path, BA, headers={}, **body).status_code == 401
    assert _post(path, BA, headers=_bearer(OTHER), **body).status_code == 403
    assert _post(path, BA, headers=_bearer("0900000001", "admin"), **body).status_code == 403


def test_history_is_closed_until_its_owner_opens_it_for_one_person():
    _join(ANNA, BA, CON)
    assert _code(_history(ANNA, BA)) == (403, "HISTORY_NOT_SHARED")
    _done(_share(BA, ANNA))
    assert _history(ANNA, BA).status_code == 200
    assert _code(_history(CON, BA)) == (403, "HISTORY_NOT_SHARED")
    assert _code(_history(BA, ANNA)) == (403, "HISTORY_NOT_SHARED")
    _done(_share(BA, ANNA, allowed=False))
    assert _code(_history(ANNA, BA)) == (403, "HISTORY_NOT_SHARED")


def test_nobody_opens_a_history_for_themselves():
    _join(ANNA, BA)
    assert _share(BA, ANNA, headers=_bearer(ANNA)).status_code == 403
    assert _code(_share(ANNA, ANNA)) == (400, "CANNOT_SHARE_WITH_SELF")
    assert _code(_share(BA, OTHER)) == (404, "MEMBER_NOT_FOUND")
    assert _code(_history(ANNA, BA)) == (403, "HISTORY_NOT_SHARED")
    assert _history(ANNA, BA, headers={}).status_code == 401
    assert _history(ANNA, BA, headers=_bearer("0900000001", "admin")).status_code == 403


def test_a_relative_sees_only_the_kind_level_and_time_of_dangerous_results():
    _join(ANNA, BA)
    _done(_share(BA, ANNA))

    def saved(kind, value, level, user):
        LookupRepository.save(kind, value, 10, level, {"graph_penalty": 90}, ["Kịch bản riêng"], user_id=user)

    saved("phone_number", "0900000999", "CRITICAL", BA)
    saved("text", "Con ơi mẹ chuyển tiền rồi", "HIGH_RISK", BA)
    saved("text", "Chuyển vào 0900000998", "CRITICAL", BA)
    saved("bank_account", "19038129", "CRITICAL", CON)
    items = _done(_history(ANNA, BA))["items"]
    assert [(i["label"], i["risk_level"]) for i in items] == [("Tin nhắn, bài đăng", "CRITICAL"), ("Số điện thoại", "CRITICAL")]
    assert all(set(i) == {"entity_type", "label", "risk_level", "created_at"} for i in items)


@pytest.mark.parametrize("leave", [lambda: _post("leave", BA), lambda: _post("remove", ANNA, member_phone=BA), lambda: _post("leave", ANNA)])
def test_leaving_the_family_closes_the_history_for_good(leave):
    _join(ANNA, BA, CON)
    _done(_share(BA, ANNA))
    _done(leave())
    assert _code(_history(ANNA, BA)) == (403, "HISTORY_NOT_SHARED")
    assert family_service.memory.history_grants == set()


def test_both_sides_see_who_can_look():
    _join(ANNA, BA)
    _done(_share(BA, ANNA))

    def flags(me, other):
        member = next(m for m in _view(me)["family"]["members"] if m["phone"] == other)
        return member["can_view_my_history"], member["shares_history_with_me"]

    assert flags(BA, ANNA) == (True, False)
    assert flags(ANNA, BA) == (False, True)


def test_an_invitation_reaches_only_devices_that_can_show_it(pushed):
    FcmAdapter.register_device(BA, "token-moi", device_id="install-moi", capabilities=["FAMILY_INVITE"])
    FcmAdapter.register_device(BA, "token-cu")
    family_id = _done(_post("invite", ANNA, member_phone=BA))["family_id"]
    assert [m.token for m in pushed] == ["token-moi"]
    assert pushed[0].notification is None
    assert pushed[0].data["type"] == "FAMILY_INVITE"
    assert (pushed[0].data["family_id"], pushed[0].data["invited_by_phone"]) == (family_id, ANNA)
    assert ANNA in pushed[0].data["body"]


def test_a_scanned_code_also_notifies(pushed):
    FcmAdapter.register_device(BA, "token-moi", device_id="install-moi", capabilities=["FAMILY_INVITE"])
    _done(_scan(ANNA, _my_code(BA)))
    assert [m.data["type"] for m in pushed] == ["FAMILY_INVITE"]


def test_a_browser_gets_an_ordinary_notification(monkeypatch):
    sent = []
    monkeypatch.setattr(WebPushService, "enabled", classmethod(lambda cls: True))
    monkeypatch.setattr(WebPushService, "_send_one", classmethod(lambda cls, sub, data: sent.append(data)))
    WebPushService.subscribe(BA, "https://push.example/ba", "p" * 20, "a" * 20)
    _done(_post("invite", ANNA, member_phone=BA))
    assert len(sent) == 1 and '"type": "FAMILY_INVITE"' in sent[0] and '"url": "/family"' in sent[0]


def test_inviting_the_same_person_again_does_not_notify_again(pushed):
    FcmAdapter.register_device(BA, "token-moi", device_id="install-moi", capabilities=["FAMILY_INVITE"])
    for _ in range(3):
        _done(_post("invite", ANNA, member_phone=BA))
        _done(_post("remove", ANNA, member_phone=BA))
    assert len(pushed) == 1


def test_one_sender_has_an_hourly_limit(monkeypatch, pushed):
    monkeypatch.setattr(family_module, "INVITES_PER_HOUR", 3)
    phones = [f"09000007{n:02d}" for n in range(5)]
    assert _code(_post("invite", ANNA, member_phone=ANNA)) == (400, "CANNOT_INVITE_SELF")
    assert [_post("invite", ANNA, member_phone=p).status_code for p in phones] == [200, 200, 200, 429, 429]
    assert _code(_scan(ANNA, _my_code(BA))) == (429, "TOO_MANY_INVITES")
    assert _post("invite", OTHER, member_phone=BA).status_code == 200


def test_an_invitation_stands_when_the_notification_fails(monkeypatch):
    monkeypatch.setattr(FcmAdapter, "send_family_invite", classmethod(lambda cls, *_: 1 / 0))
    _done(_post("invite", ANNA, member_phone=BA))
    assert len(_view(BA)["invites"]) == 1
