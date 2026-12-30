import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import sos as sos_module
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import family_service as family_module
from backend.app.services.family_service import family_service
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.web_push_service import WebPushService

anonymous = TestClient(app)


class SignedInClient:
    def _headers(self, url, phone, headers):
        if headers is not None or not phone or not url.startswith(("/api/v1/family", "/api/v1/push/web")):
            return headers
        return _bearer(phone)

    def get(self, url, params=None, headers=None):
        return anonymous.get(url, params=params, headers=self._headers(url, (params or {}).get("phone"), headers))

    def post(self, url, json=None, headers=None):
        return anonymous.post(url, json=json, headers=self._headers(url, (json or {}).get("phone"), headers))


client = SignedInClient()

OWNER, MOM, DAD, KID, OTHER = "0944000001", "0944000002", "0944000003", "0944000004", "0944000005"
NAMED = "0912345678"


@pytest.fixture(autouse=True)
def clean_state():
    mem = family_service.memory
    mem.families.clear()
    mem.members.clear()
    mem.mutes.clear()
    WebPushService.MEMORY.clear()
    FcmAdapter.DEVICE_REGISTRY.clear()
    sos_module.SOS_EVENTS_LOG.clear()
    yield
    mem.families.clear()
    mem.members.clear()
    mem.mutes.clear()
    WebPushService.MEMORY.clear()
    FcmAdapter.DEVICE_REGISTRY.clear()


def _bearer(phone: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': f'u-{phone}', 'phone': phone, 'role': role})}"}


def view(phone: str) -> dict:
    res = client.get("/api/v1/family", params={"phone": phone})
    assert res.status_code == 200, res.text
    return res.json()["data"]


def invite(me: str, target: str):
    return client.post("/api/v1/family/invite", json={"phone": me, "member_phone": target})


def respond(me: str, fid: str, accept: bool = True):
    return client.post("/api/v1/family/respond", json={"phone": me, "family_id": fid, "accept": accept})


def join(owner: str, *members: str) -> str:
    fid = None
    for m in members:
        res = invite(owner, m)
        assert res.status_code == 200, res.text
        fid = res.json()["data"]["family_id"]
        assert respond(m, fid).status_code == 200
    return fid


def members(phone: str) -> list:
    fam = view(phone)["family"]
    return [(m["phone"], m["status"], m["is_owner"]) for m in fam["members"]] if fam else []


def code(res) -> str:
    return res.json()["detail"]["code"]


def test_first_invite_creates_family_and_invitee_sees_who_invited():
    assert view(OWNER) == {"phone": OWNER, "family": None, "invites": []}
    res = invite(NAMED, MOM)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["created"] is True and data["member_phone"] == MOM

    mine = view(NAMED)["family"]
    assert mine["is_owner"] is True and mine["owner_phone"] == NAMED
    assert [(m["phone"], m["status"], m["is_owner"], m["is_me"]) for m in mine["members"]] == [
        (NAMED, "active", True, True),
        (MOM, "pending", False, False),
    ]
    assert mine["members"][0]["full_name"] == "Test User"

    theirs = view(MOM)
    assert theirs["family"] is None
    [inv] = theirs["invites"]
    assert inv["family_id"] == data["family_id"]
    assert (inv["owner_phone"], inv["owner_name"], inv["invited_by_phone"], inv["member_count"]) == (NAMED, "Test User", NAMED, 1)

    assert invite(NAMED, DAD).json()["data"]["created"] is False


def test_accepting_joins_family_and_everyone_sees_the_same_members():
    fid = join(OWNER, MOM, DAD)
    expected = [(OWNER, "active", True), (MOM, "active", False), (DAD, "active", False)]
    assert members(OWNER) == expected
    assert members(MOM) == expected
    assert members(DAD) == expected
    assert view(MOM)["family"]["id"] == fid
    assert view(MOM)["family"]["is_owner"] is False
    assert view(MOM)["invites"] == []


def test_international_format_is_normalized():
    res = client.post("/api/v1/family/invite", json={"phone": "+84 944 000 001", "member_phone": "84944000002"}, headers=_bearer(OWNER))
    assert res.status_code == 200
    assert res.json()["data"]["member_phone"] == MOM
    assert members(OWNER) == [(OWNER, "active", True), (MOM, "pending", False)]
    assert client.get("/api/v1/family", params={"phone": "12345"}).status_code == 422
    assert client.get("/api/v1/family", params={"phone": "abcdefghij"}).status_code == 400


def test_invite_rules():
    assert code(invite(OWNER, OWNER)) == "CANNOT_INVITE_SELF"
    join(OWNER, MOM)
    assert invite(OWNER, KID).status_code == 200
    dup = invite(OWNER, KID)
    assert dup.status_code == 409 and code(dup) == "ALREADY_INVITED"
    again = invite(OWNER, MOM)
    assert again.status_code == 409 and code(again) == "ALREADY_MEMBER"
    not_owner = invite(MOM, DAD)
    assert not_owner.status_code == 403 and code(not_owner) == "FAMILY_OWNER_ONLY"
    join(OTHER, DAD)
    taken = invite(OWNER, DAD)
    assert taken.status_code == 409 and code(taken) == "IN_OTHER_FAMILY"
    owner_elsewhere = invite(DAD, KID)
    assert owner_elsewhere.status_code == 403


def test_family_size_limit(monkeypatch):
    monkeypatch.setattr(family_module, "FAMILY_MAX_MEMBERS", 3)
    join(OWNER, MOM)
    assert invite(OWNER, DAD).status_code == 200
    full = invite(OWNER, KID)
    assert full.status_code == 409 and code(full) == "FAMILY_FULL"


def test_decline_and_unknown_invites():
    fid = invite(OWNER, MOM).json()["data"]["family_id"]
    assert respond(MOM, fid, accept=False).json()["data"] == {"family_id": fid, "joined": False}
    assert view(MOM)["invites"] == []
    assert members(OWNER) == [(OWNER, "active", True)]
    missing = respond(MOM, fid)
    assert missing.status_code == 404 and code(missing) == "INVITE_NOT_FOUND"
    assert code(respond(MOM, "not-a-uuid")) == "INVITE_NOT_FOUND"
    assert code(respond(KID, fid)) == "INVITE_NOT_FOUND"


def test_accepting_one_invite_drops_the_others_and_busy_members_must_leave_first():
    a = invite(OWNER, KID).json()["data"]["family_id"]
    b = invite(OTHER, KID).json()["data"]["family_id"]
    assert len(view(KID)["invites"]) == 2
    assert respond(KID, a).status_code == 200
    assert view(KID)["invites"] == []
    assert members(OTHER) == [(OTHER, "active", True)]
    assert code(respond(KID, b)) == "INVITE_NOT_FOUND"

    c = invite(OTHER, MOM).json()["data"]["family_id"]
    d = invite(DAD, MOM).json()["data"]["family_id"]
    assert respond(MOM, d).status_code == 200
    family_service.memory.members[(c, MOM)] = {"phone": MOM, "status": "pending", "invited_by": OTHER, "created_at": "z", "joined_at": None}
    busy = respond(MOM, c)
    assert busy.status_code == 409 and code(busy) == "IN_OTHER_FAMILY"


def test_member_leaves_and_owner_leaving_hands_over_to_earliest_member():
    join(OWNER, MOM, DAD)
    invite(OWNER, KID)
    assert client.post("/api/v1/family/leave", json={"phone": DAD}).json()["data"]["new_owner_phone"] is None
    assert members(OWNER) == [(OWNER, "active", True), (MOM, "active", False), (KID, "pending", False)]
    assert view(DAD)["family"] is None

    res = client.post("/api/v1/family/leave", json={"phone": OWNER}).json()["data"]
    assert res == {"family_id": res["family_id"], "dissolved": False, "new_owner_phone": MOM}
    assert members(MOM) == [(MOM, "active", True), (KID, "pending", False)]
    assert view(KID)["invites"][0]["owner_phone"] == MOM
    assert invite(MOM, OWNER).status_code == 200


def test_last_active_member_leaving_dissolves_family_and_its_invites():
    invite(OWNER, MOM)
    res = client.post("/api/v1/family/leave", json={"phone": OWNER})
    assert res.json()["data"]["dissolved"] is True
    assert view(MOM)["invites"] == []
    assert view(OWNER)["family"] is None
    gone = client.post("/api/v1/family/leave", json={"phone": OWNER})
    assert gone.status_code == 404 and code(gone) == "NOT_IN_FAMILY"


def test_owner_removes_members_and_cancels_invites():
    join(OWNER, MOM, DAD)
    invite(OWNER, KID)
    remove = lambda me, target: client.post("/api/v1/family/remove", json={"phone": me, "member_phone": target})
    assert remove(MOM, DAD).status_code == 403
    kicked = remove(OWNER, DAD).json()["data"]
    assert kicked["removed"] == DAD and kicked["was_pending"] is False
    assert view(DAD)["family"] is None
    assert remove(OWNER, KID).json()["data"]["was_pending"] is True
    assert view(KID)["invites"] == []
    assert members(OWNER) == [(OWNER, "active", True), (MOM, "active", False)]
    assert code(remove(OWNER, KID)) == "MEMBER_NOT_FOUND"
    assert code(remove(OWNER, OWNER)) == "USE_LEAVE"
    assert code(remove(OTHER, MOM)) == "NOT_IN_FAMILY"


def test_mute_is_personal_and_is_cleared_when_someone_leaves():
    join(OWNER, MOM, DAD)
    invite(OWNER, KID)
    mute = lambda me, target, on=True: client.post("/api/v1/family/mute", json={"phone": me, "member_phone": target, "muted": on})
    assert mute(MOM, DAD).json()["data"] == {"member_phone": DAD, "muted": True}
    flags = {m["phone"]: m["muted"] for m in view(MOM)["family"]["members"]}
    assert flags == {OWNER: False, MOM: False, DAD: True, KID: False}
    assert all(not m["muted"] for m in view(DAD)["family"]["members"])
    assert family_service.recipients(DAD) == [OWNER]
    assert sorted(family_service.recipients(MOM)) == sorted([OWNER, DAD])

    assert code(mute(MOM, MOM)) == "CANNOT_MUTE_SELF"
    assert code(mute(MOM, KID)) == "MEMBER_NOT_FOUND"
    assert code(mute(MOM, OTHER)) == "MEMBER_NOT_FOUND"
    assert code(mute(OTHER, MOM)) == "MEMBER_NOT_FOUND"

    assert mute(MOM, DAD, False).status_code == 200
    assert sorted(family_service.recipients(DAD)) == sorted([OWNER, MOM])

    mute(MOM, DAD)
    mute(DAD, MOM)
    client.post("/api/v1/family/leave", json={"phone": DAD})
    assert family_module.family_service.memory.mutes == set()
    join(OWNER, DAD)
    assert sorted(family_service.recipients(DAD)) == sorted([OWNER, MOM])


PUSH_SUB = {"endpoint": "https://push.example/spy", "keys": {"p256dh": "B" * 87, "auth": "a" * 22}}


def _calls_as(phone: str, fid: str) -> list:
    return [
        ("GET", "/api/v1/family", {"params": {"phone": phone}}),
        ("GET", "/api/v1/family/alerts", {"params": {"phone": phone}}),
        ("POST", "/api/v1/family/invite", {"json": {"phone": phone, "member_phone": OTHER}}),
        ("POST", "/api/v1/family/respond", {"json": {"phone": phone, "family_id": fid, "accept": True}}),
        ("POST", "/api/v1/family/remove", {"json": {"phone": phone, "member_phone": MOM}}),
        ("POST", "/api/v1/family/mute", {"json": {"phone": phone, "member_phone": MOM, "muted": True}}),
        ("POST", "/api/v1/family/leave", {"json": {"phone": phone}}),
        ("POST", "/api/v1/push/web/subscribe", {"json": {"phone": phone, "subscription": PUSH_SUB}}),
        ("POST", "/api/v1/push/web/unsubscribe", {"json": {"phone": phone, "endpoint": "https://push.example/own"}}),
        ("POST", "/api/v1/push/web/test", {"json": {"phone": phone}}),
    ]


@pytest.mark.parametrize("require_sos_auth", [False, True])
@pytest.mark.parametrize(
    "headers, status, error",
    [
        ({}, 401, "FAMILY_AUTH_REQUIRED"),
        ({"Authorization": ""}, 401, "FAMILY_AUTH_REQUIRED"),
        ({"Authorization": "Basic abc"}, 401, "INVALID_AUTH_HEADER"),
        ({"Authorization": "Bearer forged.token.value"}, 401, "TOKEN_EXPIRED_OR_INVALID"),
        (_bearer(OTHER), 403, "SOS_IDENTITY_MISMATCH"),
    ],
)
def test_knowing_a_phone_number_is_not_enough_to_act_as_its_owner(monkeypatch, headers, status, error, require_sos_auth):
    monkeypatch.setattr(settings, "SOS_REQUIRE_AUTH", require_sos_auth)
    sent = _enable_push(monkeypatch)
    fid = join(OWNER, MOM)
    assert invite(OWNER, KID).status_code == 200
    assert subscribe(OWNER, "https://push.example/own").status_code == 200
    before = members(OWNER)

    for victim in (OWNER, KID):
        for method, url, kwargs in _calls_as(victim, fid):
            res = anonymous.request(method, url, headers=headers, **kwargs)
            assert (res.status_code, code(res)) == (status, error), (method, url, res.text)

    assert members(OWNER) == before
    assert family_service.memory.mutes == set()
    assert [s["endpoint"] for s in WebPushService.subscriptions(OWNER)] == ["https://push.example/own"]
    assert WebPushService.subscriptions(KID) == []
    assert sent == []


def test_owner_and_admin_tokens_still_work():
    join(OWNER, MOM)
    for headers in (_bearer(OWNER), _bearer(MOM, "admin")):
        assert anonymous.get("/api/v1/family", params={"phone": OWNER}, headers=headers).status_code == 200


def test_sos_from_the_app_still_works_without_a_token_and_reaches_the_family():
    join(NAMED, MOM)
    res = anonymous.post("/api/v1/sos/trigger", json={"user_id": NAMED, "suspicious_entity": "0909000111", "credit_score": 10})
    assert res.status_code == 200
    alerts = client.get("/api/v1/family/alerts", params={"phone": MOM}).json()["data"]["alerts"]
    assert [a["suspicious_entity"] for a in alerts] == ["0909000111"]


def test_placeholder_names_from_the_app_are_hidden(monkeypatch):
    from backend.app.api.v1.endpoints import auth

    monkeypatch.setitem(auth.USER_STORE, MOM, {"full_name": "SmartGuard 0002"})
    monkeypatch.setitem(auth.USER_STORE, DAD, {"full_name": "  Trần Văn Bố  "})
    join(OWNER, MOM, DAD)
    names = {m["phone"]: m["full_name"] for m in view(OWNER)["family"]["members"]}
    assert names == {OWNER: None, MOM: None, DAD: "Trần Văn Bố"}


def test_database_errors_are_reported_instead_of_silently_using_memory(monkeypatch):
    monkeypatch.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://nobody@127.0.0.1:1/none?connect_timeout=1"))
    res = client.get("/api/v1/family", params={"phone": OWNER})
    assert res.status_code == 503 and code(res) == "FAMILY_STORE_UNAVAILABLE"


def _enable_push(monkeypatch, outcomes: dict | None = None):
    sent = []
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", "BPublicKey")
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", "private")

    def fake(cls, sub, data):
        sent.append((sub["endpoint"], data))
        return (outcomes or {}).get(sub["endpoint"])

    monkeypatch.setattr(WebPushService, "_send_one", classmethod(fake))
    return sent


def subscribe(phone: str, endpoint: str, **over):
    body = {"phone": phone, "subscription": {"endpoint": endpoint, "keys": {"p256dh": "B" * 87, "auth": "a" * 22}}}
    body.update(over)
    return client.post("/api/v1/push/web/subscribe", json=body)


def test_web_push_key_and_subscription_rules(monkeypatch):
    assert client.get("/api/v1/push/web/public-key").json()["data"] == {"enabled": False, "public_key": None}
    _enable_push(monkeypatch)
    assert client.get("/api/v1/push/web/public-key").json()["data"] == {"enabled": True, "public_key": "BPublicKey"}

    assert subscribe(MOM, "http://push.example/x").json()["detail"]["code"] == "INVALID_PUSH_ENDPOINT"
    assert subscribe(MOM, "https://push.example/a b").status_code == 400
    bad = {"subscription": {"endpoint": "https://push.example/x", "keys": {"p256dh": "B" * 40 + "!!", "auth": "a" * 22}}}
    assert subscribe(MOM, "", **bad).json()["detail"]["code"] == "INVALID_PUSH_KEYS"
    assert subscribe(MOM, "https://push.example/1").status_code == 200
    assert subscribe(MOM, "https://push.example/1").status_code == 200
    assert [s["endpoint"] for s in WebPushService.subscriptions(MOM)] == ["https://push.example/1"]
    assert subscribe(DAD, "https://push.example/1").status_code == 200
    assert WebPushService.subscriptions(MOM) == []
    assert subscribe(MOM, "https://push.example/2", user_agent="Chrome").status_code == 200
    assert subscribe(OWNER, "https://push.example/3", headers=None).status_code == 200
    assert client.post("/api/v1/push/web/subscribe", json={"phone": OWNER, "subscription": {"endpoint": "https://p.example/4", "keys": {"p256dh": "B" * 87, "auth": "a" * 22}}}, headers=_bearer(MOM)).status_code == 403

    out = client.post("/api/v1/push/web/unsubscribe", json={"phone": MOM, "endpoint": "https://push.example/2"})
    assert out.json()["data"]["removed"] is True
    again = client.post("/api/v1/push/web/unsubscribe", json={"phone": MOM, "endpoint": "https://push.example/2"})
    assert again.json()["data"]["removed"] is False


def test_web_push_test_message(monkeypatch):
    sent = _enable_push(monkeypatch)
    none = client.post("/api/v1/push/web/test", json={"phone": MOM})
    assert none.status_code == 404 and code(none) == "NO_WEB_SUBSCRIPTION"
    subscribe(MOM, "https://push.example/m")
    res = client.post("/api/v1/push/web/test", json={"phone": MOM}).json()["data"]
    assert (res["sent"], res["total"]) == (1, 1)
    assert sent[0][0] == "https://push.example/m"
    assert '"type": "TEST"' in sent[0][1]


def test_web_push_without_keys_is_reported_as_pending():
    subscribe(MOM, "https://push.example/m")
    res = client.post("/api/v1/push/web/test", json={"phone": MOM}).json()["data"]
    assert res["sent"] == 0
    assert res["deliveries"][0]["delivery_status"] == "PENDING"


def test_sos_reaches_every_family_member_except_those_who_muted_the_sender(monkeypatch):
    sent = _enable_push(monkeypatch, {"https://push.example/dad-old": 410, "https://push.example/kid": 500})
    join(NAMED, MOM, DAD, KID)
    invite(NAMED, OTHER)
    client.post("/api/v1/family/mute", json={"phone": KID, "member_phone": NAMED, "muted": True})
    client.post("/api/v1/family/mute", json={"phone": DAD, "member_phone": MOM, "muted": True})
    subscribe(MOM, "https://push.example/mom")
    subscribe(DAD, "https://push.example/dad-old")
    subscribe(KID, "https://push.example/kid")
    subscribe(OTHER, "https://push.example/other")
    FcmAdapter.register_device(DAD, "fcm_token_for_dad_phone_1234567890")

    res = client.post("/api/v1/sos/trigger", json={"user_id": NAMED, "suspicious_entity": "0909999888", "credit_score": 12}, headers=_bearer(NAMED))
    assert res.status_code == 200
    deliveries = res.json()["deliveries"]
    web = {d["guardian_phone"]: d["delivery_status"] for d in deliveries if d.get("channel") == "WEB_PUSH"}
    assert web == {MOM: "SENT", DAD: "FAILED"}
    fcm_phones = sorted(d["guardian_phone"] for d in deliveries if d.get("channel") != "WEB_PUSH")
    assert fcm_phones == sorted([MOM, DAD])
    assert [e for e, _ in sent] == ["https://push.example/mom", "https://push.example/dad-old"]
    assert "Test User vừa gặp đối tượng nguy hiểm: 0909999888" in sent[0][1]
    assert '"url": "/family"' in sent[0][1]
    assert WebPushService.subscriptions(DAD) == []
    assert WebPushService.subscriptions(MOM) != []

    sent.clear()
    client.post("/api/v1/sos/trigger", json={"user_id": MOM, "suspicious_entity": "1234567890", "credit_score": 5})
    assert [e for e, _ in sent] == ["https://push.example/kid"]


def test_sos_still_reaches_old_guardian_links_once(monkeypatch):
    sent = _enable_push(monkeypatch)
    join(OWNER, MOM)
    client.post("/api/v1/sos/link-guardian", json={"user_phone": OWNER, "guardian_phone": MOM, "relationship": "Mẹ"})
    client.post("/api/v1/sos/confirm-guardian", json={"user_phone": OWNER, "guardian_phone": MOM})
    client.post("/api/v1/sos/link-guardian", json={"user_phone": OWNER, "guardian_phone": DAD, "relationship": "Bố"})
    client.post("/api/v1/sos/confirm-guardian", json={"user_phone": OWNER, "guardian_phone": DAD})
    client.post("/api/v1/sos/link-guardian", json={"user_phone": OWNER, "guardian_phone": KID, "relationship": "Con"})
    for p in (MOM, DAD, KID):
        subscribe(p, f"https://push.example/{p}")
    deliveries = client.post("/api/v1/sos/trigger", json={"user_id": OWNER, "suspicious_entity": "x", "credit_score": 9}, headers=_bearer(OWNER)).json()["deliveries"]
    assert sorted(e for e, _ in sent) == sorted([f"https://push.example/{DAD}", f"https://push.example/{MOM}"])
    assert sorted(d["guardian_phone"] for d in deliveries if d.get("channel") != "WEB_PUSH") == sorted([DAD, MOM])
    sos_module.GUARDIAN_LINKS.pop(OWNER, None)


def test_family_member_with_an_unanswered_old_invite_still_gets_the_phone_alert():
    join(OWNER, MOM, KID)
    client.post("/api/v1/family/mute", json={"phone": KID, "member_phone": OWNER, "muted": True})
    for p in (MOM, DAD, KID):
        client.post("/api/v1/sos/link-guardian", json={"user_phone": OWNER, "guardian_phone": p, "relationship": "Nhà"})
    deliveries = client.post("/api/v1/sos/trigger", json={"user_id": OWNER, "suspicious_entity": "x", "credit_score": 9}, headers=_bearer(OWNER)).json()["deliveries"]
    sos_module.GUARDIAN_LINKS.pop(OWNER, None)
    assert [d["guardian_phone"] for d in deliveries if d.get("channel") != "WEB_PUSH"] == [MOM]


def test_family_alerts_show_recent_sos_from_other_members_only():
    join(NAMED, MOM)
    invite(NAMED, DAD)
    for who, entity in ((MOM, "0909000111"), (NAMED, "0909000222"), (DAD, "0909000333"), (OTHER, "0909000444")):
        assert client.post("/api/v1/sos/trigger", json={"user_id": who, "suspicious_entity": entity, "credit_score": 10}).status_code == 200
    mine = client.get("/api/v1/family/alerts", params={"phone": NAMED}).json()["data"]["alerts"]
    assert [(a["user_phone"], a["suspicious_entity"]) for a in mine] == [(MOM, "0909000111")]
    theirs = client.get("/api/v1/family/alerts", params={"phone": MOM}).json()["data"]["alerts"]
    assert [(a["user_phone"], a["suspicious_entity"], a["full_name"]) for a in theirs] == [(NAMED, "0909000222", "Test User")]
    client.post("/api/v1/sos/trigger", json={"user_id": NAMED, "suspicious_entity": "0909000555", "credit_score": 10})
    latest = client.get("/api/v1/family/alerts", params={"phone": MOM, "limit": 1}).json()["data"]["alerts"]
    assert [a["suspicious_entity"] for a in latest] == ["0909000555"]
    assert client.get("/api/v1/family/alerts", params={"phone": OTHER}).json()["data"]["alerts"] == []


def test_members_are_listed_in_the_order_they_joined_and_the_earliest_inherits_ownership():
    fid = invite(OWNER, MOM).json()["data"]["family_id"]
    invite(OWNER, DAD)
    invite(OWNER, KID)
    respond(DAD, fid)
    respond(MOM, fid)
    assert [p for p, _, _ in members(OWNER)] == [OWNER, DAD, MOM, KID]
    client.post("/api/v1/family/leave", json={"phone": OWNER})
    assert members(MOM)[0] == (DAD, "active", True)


def test_newest_invite_comes_first_and_a_used_invite_cannot_be_answered_again():
    a = invite(OWNER, KID).json()["data"]["family_id"]
    b = invite(OTHER, KID).json()["data"]["family_id"]
    assert [i["family_id"] for i in view(KID)["invites"]] == [b, a]
    assert respond(KID, a).status_code == 200
    again = respond(KID, a)
    assert again.status_code == 404 and code(again) == "INVITE_NOT_FOUND"


def test_kicking_a_member_clears_their_mutes():
    join(OWNER, MOM, DAD)
    client.post("/api/v1/family/mute", json={"phone": DAD, "member_phone": MOM, "muted": True})
    client.post("/api/v1/family/mute", json={"phone": MOM, "member_phone": OWNER, "muted": True})
    client.post("/api/v1/family/remove", json={"phone": OWNER, "member_phone": DAD})
    assert family_service.memory.mutes == {(MOM, OWNER)}


def test_web_push_needs_both_vapid_keys(monkeypatch):
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", "BPublicKey")
    assert client.get("/api/v1/push/web/public-key").json()["data"]["enabled"] is False
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", "  ")
    assert WebPushService.enabled() is False


def _real_browser_keys():
    import base64
    import os

    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    def b64(raw: bytes) -> str:
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()

    vapid = ec.generate_private_key(ec.SECP256R1())
    browser = ec.generate_private_key(ec.SECP256R1()).public_key()
    point = serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    return (
        b64(vapid.public_key().public_bytes(*point)),
        b64(vapid.private_numbers().private_value.to_bytes(32, "big")),
        b64(browser.public_bytes(*point)),
        b64(os.urandom(16)),
    )


def test_real_web_push_signs_with_the_default_subject_and_survives_send_errors(monkeypatch):
    import requests

    public, private, p256dh, auth = _real_browser_keys()
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", public)
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", private)
    posted = []

    class Ok:
        status_code = 201
        text = ""
        headers = {}

    def fake_post(url, **kwargs):
        posted.append((url, kwargs["headers"]))
        return Ok()

    monkeypatch.setattr(requests, "post", fake_post)
    assert client.post("/api/v1/push/web/subscribe", json={"phone": MOM, "subscription": {"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "keys": {"p256dh": p256dh, "auth": auth}}}).status_code == 200
    res = client.post("/api/v1/push/web/test", json={"phone": MOM}).json()["data"]
    assert (res["sent"], res["total"]) == (1, 1)
    assert posted[0][0] == "https://fcm.googleapis.com/fcm/send/abc"
    assert posted[0][1]["Authorization"].startswith("vapid t=")

    def broken_post(url, **kwargs):
        raise requests.ConnectionError("network down")

    monkeypatch.setattr(requests, "post", broken_post)
    res = client.post("/api/v1/push/web/test", json={"phone": MOM})
    assert res.status_code == 200
    assert res.json()["data"]["deliveries"][0]["delivery_status"] == "FAILED"
