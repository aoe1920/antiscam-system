import asyncio
import re
import socket
import threading
import time
from concurrent.futures import Future, ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import auth, sos
from backend.app.core import database, runtime_infra
from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import HotLookupCache, PgConnectionPool, RateLimitGuard
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.services import fcm_service
from backend.app.services.family_service import FamilyError, family_service
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.ml_classifier_service import VietnameseScamMLClassifier
from backend.app.services.repositories import OutboxSyncService
from backend.app.services.web_push_service import WebPushService

client = TestClient(app, raise_server_exceptions=False)

ME, GUARDIAN, MOM, DAD, KID, SISTER = (f"09000007{n:02d}" for n in range(1, 7))
READY = b"Z\0\0\0\x05I"
LOGGED_IN = b"R\0\0\0\x08\0\0\0\0"
NO_ROWS = b"T\0\0\0\x06\0\0" + b"C\0\0\0\x0dSELECT 0\0"
SHUTDOWN = b"E\0\0\0\x23SFATAL\0C57P01\0Mshutting down\0\0"


class FakePostgres:
    """Speaks enough of the protocol for psycopg to connect and to get an empty answer to every query."""

    def __init__(self):
        self.greets = True
        self.answers = True
        self.clients = []
        self.listener = socket.create_server(("127.0.0.1", 0))
        self.dsn = f"postgresql://u@127.0.0.1:{self.listener.getsockname()[1]}/db?sslmode=disable&gssencmode=disable"
        threading.Thread(target=self._serve, daemon=True).start()

    def _serve(self):
        while True:
            try:
                sock = self.listener.accept()[0]
            except OSError:
                return
            self.clients.append(sock)
            threading.Thread(target=self._talk, args=(sock,), daemon=True).start()

    def _talk(self, sock):
        try:
            with sock.makefile("rb") as stream:
                stream.read(int.from_bytes(stream.read(4), "big") - 4)
                if self.greets:
                    sock.sendall(LOGGED_IN + READY)
                while kind := stream.read(1):
                    stream.read(int.from_bytes(stream.read(4), "big") - 4)
                    if self.answers and kind == b"Q":
                        sock.sendall(NO_ROWS + READY)
                    elif self.answers and kind == b"S":
                        sock.sendall(b"1\0\0\0\x04" + b"2\0\0\0\x04" + NO_ROWS + READY)
        except OSError:
            pass

    def hang_up(self, last_words=b""):
        while self.clients:
            sock = self.clients.pop()
            try:
                sock.sendall(last_words)
                sock.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            sock.close()

    def close(self):
        self.listener.close()
        self.hang_up()


@pytest.fixture(autouse=True)
def clean_state(monkeypatch):
    def reset():
        mem = family_service.memory
        for store in (mem.families, mem.members, mem.mutes, family_service._contacts, WebPushService.MEMORY):
            store.clear()
        for store in (FcmAdapter.DEVICE_REGISTRY, sos.GUARDIAN_LINKS, sos._RECENT_SOS_COOLDOWN, sos.SOS_EVENTS_LOG):
            store.clear()
        PgConnectionPool._idle_queues.clear()
        PgConnectionPool._failed_at = None
        RateLimitGuard.reset()

    reset()
    monkeypatch.setattr(database, "GraphDatabase", None)
    yield
    reset()


@pytest.fixture
def postgres():
    server = FakePostgres()
    yield server
    server.close()


@pytest.fixture
def pushed(monkeypatch):
    """Every SOS that left the server, as (address, seconds on the clock)."""
    sent = []
    fake = SimpleNamespace(
        Message=SimpleNamespace, AndroidConfig=SimpleNamespace, send=lambda msg, app: sent.append((msg.token, time.monotonic()))
    )
    monkeypatch.setattr(fcm_service, "messaging", fake)
    monkeypatch.setattr(FcmAdapter, "get_firebase_app", classmethod(lambda cls: object()))
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", "BPublicKey")
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", "private")
    monkeypatch.setattr(
        WebPushService, "_send_one", classmethod(lambda cls, sub, data: sent.append((sub["endpoint"], time.monotonic())))
    )
    return sent


def _go_live(monkeypatch, dsn):
    monkeypatch.delenv("PYTEST_CURRENT_TEST")
    monkeypatch.setattr(settings, "DATABASE_URL", dsn)


def _within(seconds, fn, *args, **kwargs):
    """Runs fn on the side, so that a hang fails the test instead of blocking it."""
    done = Future()

    def run():
        try:
            done.set_result(fn(*args, **kwargs))
        except BaseException as exc:
            done.set_exception(exc)

    threading.Thread(target=run, daemon=True).start()
    return done.result(timeout=seconds)


def _at_once(count, fn):
    barrier = threading.Barrier(count)

    def run(n):
        barrier.wait()
        return fn(n)

    with ThreadPoolExecutor(count) as pool:
        return list(pool.map(run, range(count)))


def _until(check, seconds=5):
    deadline = time.monotonic() + seconds
    while not check() and time.monotonic() < deadline:
        time.sleep(0.02)
    return check()


def _sos(entity="0900000799", sender=ME):
    token = create_access_token({"sub": "usr-timeouts", "phone": sender, "role": "user"})
    return client.post(
        "/api/v1/sos/trigger",
        json={"user_id": sender, "suspicious_entity": entity, "credit_score": 5},
        headers={"Authorization": f"Bearer {token}"},
    )


def _join(owner, *phones):
    for phone in phones:
        fid = family_service.invite(owner, phone)["family_id"]
        family_service.respond(phone, fid, True)


def _browser(phone):
    WebPushService.subscribe(phone, f"web-{phone}", "p", "a")


def test_only_one_function_opens_connections():
    root = Path(runtime_infra.__file__).parents[1]
    found = [
        path.name
        for path in root.rglob("*.py")
        for _ in re.findall(r"(?:psycopg\.|AsyncConnection|\bConnection|_BoundedConnection)\.?connect\(|psycopg_pool", path.read_text("utf-8"))
    ]
    assert found == ["runtime_infra.py"]


def test_all_addresses_of_a_host_share_eight_seconds(monkeypatch):
    clock, tried = [100.0], []

    def refuse(dsn, **kwargs):
        tried.append((kwargs.get("hostaddr"), kwargs["connect_timeout"]))
        clock[0] += kwargs["connect_timeout"]
        raise psycopg.OperationalError("timeout")

    found = [(2, 1, 6, "", (f"192.0.2.{n}", 6543)) for n in (1, 2, 3)]
    monkeypatch.setattr(runtime_infra, "time", SimpleNamespace(monotonic=lambda: clock[0]))
    monkeypatch.setattr(runtime_infra.socket, "getaddrinfo", lambda *_, **__: found)
    monkeypatch.setattr(runtime_infra._BoundedConnection, "connect", refuse)
    with pytest.raises(psycopg.OperationalError):
        PgConnectionPool.connect("postgresql://u@db.test:6543/x")
    assert [address for address, _ in tried] == ["192.0.2.1", "192.0.2.2", "192.0.2.3"]
    assert sum(seconds for _, seconds in tried) <= 8

    tried.clear()
    monkeypatch.setattr(runtime_infra.socket, "getaddrinfo", lambda *_, **__: found[:1])
    with pytest.raises(psycopg.OperationalError):
        PgConnectionPool.connect("postgresql://u@db.test:6543/x")
    assert tried == [("192.0.2.1", 8)]


def test_pooler_connections_never_prepare_statements(monkeypatch):
    seen = []
    monkeypatch.setattr(runtime_infra._BoundedConnection, "connect", lambda dsn, **kwargs: seen.append(kwargs))
    monkeypatch.setattr(runtime_infra.socket, "getaddrinfo", lambda *_, **__: [(2, 1, 6, "", ("192.0.2.1", 6543))])
    PgConnectionPool.connect("postgresql://u@db.test:6543/x")
    PgConnectionPool.connect("postgresql://u@db.test:5432/x")
    assert seen[0]["prepare_threshold"] is None and "prepare_threshold" not in seen[1]


def test_waiting_for_a_connection_stops_in_time(postgres, monkeypatch):
    assert PgConnectionPool.TIMEOUT_SEC == 8
    monkeypatch.setattr(PgConnectionPool, "TIMEOUT_SEC", 2)
    postgres.greets = False
    with pytest.raises(psycopg.OperationalError):
        _within(4, PgConnectionPool.connect, postgres.dsn)
    assert PgConnectionPool.recently_failed()


@pytest.mark.parametrize("autocommit", [True, False])
def test_waiting_for_an_answer_stops_in_time(postgres, monkeypatch, autocommit):
    monkeypatch.setattr(PgConnectionPool, "TIMEOUT_SEC", 1)
    conn = PgConnectionPool.connect(postgres.dsn, autocommit=autocommit)
    conn.execute("SELECT %s", (1,))
    assert not PgConnectionPool.recently_failed()
    postgres.answers = False
    with pytest.raises(psycopg.OperationalError):
        _within(3, conn.execute, "SELECT %s", (1,))
    assert conn.closed and PgConnectionPool.recently_failed()


@pytest.mark.parametrize("last_words", [b"", SHUTDOWN], ids=["plain", "with a message"])
def test_connection_closed_by_the_server_is_not_used_again(postgres, last_words):
    for _ in range(2):
        with PgConnectionPool.connection(postgres.dsn) as conn:
            conn.execute("SELECT 1")
    assert len(postgres.clients) == 1
    postgres.hang_up(last_words)
    time.sleep(0.1)
    with PgConnectionPool.connection(postgres.dsn) as conn:
        conn.execute("SELECT 1")
    assert len(postgres.clients) == 1


def test_connection_left_idle_for_long_is_not_used_again(postgres, monkeypatch):
    with PgConnectionPool.connection(postgres.dsn) as first:
        first.execute("SELECT 1")
    monkeypatch.setattr(PgConnectionPool, "MAX_IDLE_SEC", 0)
    with PgConnectionPool.connection(postgres.dsn) as second:
        second.execute("SELECT 1")
    assert first is not second and first.closed


def test_health_and_remembered_lookups_answer_while_a_login_waits(postgres, monkeypatch):
    lookup = {"entity_type": "phone_number", "value": "0900000798"}

    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as http:
            await http.post("/api/v1/verify/entity", json=lookup)
            postgres.answers = False
            started = time.monotonic()
            login = asyncio.create_task(http.post("/api/v1/auth/login", json={"phone": ME, "password": "Password123@"}))
            await asyncio.sleep(0.05)
            replies = await asyncio.gather(http.get("/health"), http.post("/api/v1/verify/entity", json=lookup))
            quick = time.monotonic() - started
            assert not login.done()
            return [r.status_code for r in replies], quick, (await login).status_code, time.monotonic() - started

    monkeypatch.setattr(PgConnectionPool, "TIMEOUT_SEC", 2)
    _go_live(monkeypatch, postgres.dsn)
    replies, quick, login, slow = _within(10, asyncio.run, scenario())
    assert replies == [200, 200] and quick < 0.5
    assert login == 401 and slow >= 2


def test_keepalive_reports_a_silent_database_without_blocking(postgres, monkeypatch):
    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as http:
            started = time.monotonic()
            ping = asyncio.create_task(http.get("/keepalive?db=true"))
            await asyncio.sleep(0.05)
            await http.get("/health")
            quick = time.monotonic() - started
            return quick, (await ping).json(), time.monotonic() - started

    monkeypatch.setattr(PgConnectionPool, "TIMEOUT_SEC", 1)
    postgres.answers = False
    _go_live(monkeypatch, postgres.dsn)
    quick, body, slow = _within(5, asyncio.run, scenario())
    assert quick < 0.5 and slow < 2.5
    assert body["status"] == "awake" and body["postgres"] == "error"


def _known_relatives():
    sos.GUARDIAN_LINKS[ME] = [{"guardian_phone": GUARDIAN, "is_confirmed": True, "can_receive_sos": True}]
    _join(ME, MOM, DAD, KID, SISTER)
    family_service.mute(DAD, ME, True)
    family_service.leave(KID)
    for phone in (GUARDIAN, MOM, DAD, KID):
        FcmAdapter.register_device(phone, f"fcm-{phone}")
    for phone in (MOM, KID, SISTER):
        _browser(phone)
    return sorted([f"fcm-{GUARDIAN}", f"fcm-{MOM}", f"web-{MOM}", f"web-{SISTER}"])


@pytest.mark.parametrize("failure", ["no greeting", "no answer", "refused"])
def test_sos_reaches_known_relatives_while_the_database_is_down(postgres, pushed, monkeypatch, failure):
    expected = _known_relatives()
    postgres.greets = failure != "no greeting"
    postgres.answers = False
    if failure == "refused":
        postgres.listener.close()
    _go_live(monkeypatch, postgres.dsn)

    started = time.monotonic()
    res = _within(9, _sos)
    assert res.status_code == 200
    assert sorted(address for address, _ in pushed) == expected
    assert min(at for _, at in pushed) - started < 5
    assert {d["guardian_phone"] for d in res.json()["deliveries"]} == {GUARDIAN, MOM, SISTER}

    pushed.clear()
    PgConnectionPool.note_failure()
    started = time.monotonic()
    assert _within(9, _sos, "0900000797").status_code == 200
    assert sorted(address for address, _ in pushed) == expected
    assert max(at for _, at in pushed) - started < 1


def test_sos_starts_in_time_when_every_other_request_is_stuck(postgres, pushed, monkeypatch):
    expected = _known_relatives()
    postgres.answers = False
    _go_live(monkeypatch, postgres.dsn)

    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", timeout=60) as http:
            body = {"phone": "0900000796", "password": "Password123@"}
            stuck = [asyncio.create_task(http.post("/api/v1/auth/login", json=body)) for _ in range(60)]
            await asyncio.sleep(0.5)
            started = time.monotonic()
            res = await http.post("/api/v1/sos/trigger", json={"user_id": ME, "suspicious_entity": "0900000799", "credit_score": 5})
            first = min(at for _, at in pushed) - started
            postgres.close()
            await asyncio.gather(*stuck)
            return res.status_code, first

    monkeypatch.setattr(RateLimitGuard, "check_request", classmethod(lambda cls, *_, **__: (True, 1, 0)))
    status, first = _within(40, asyncio.run, scenario())
    assert status == 200 and first < 5
    assert sorted(address for address, _ in pushed) == expected


def test_relatives_found_late_are_still_alerted_once(pushed, monkeypatch):
    sos.GUARDIAN_LINKS[ME] = [{"guardian_phone": GUARDIAN, "is_confirmed": True, "can_receive_sos": True}]
    for phone in (GUARDIAN, MOM):
        FcmAdapter.register_device(phone, f"fcm-{phone}")
    links = [{"guardian_phone": p, "is_confirmed": True, "can_receive_sos": True} for p in (GUARDIAN, MOM)]
    saved = []

    def slow(cls, phone):
        if threading.current_thread().name.startswith("sg-sos-lookup"):
            time.sleep(0.6)
            return links
        return []

    monkeypatch.setattr(SupabasePgStore, "list_family_guardians", classmethod(slow))
    monkeypatch.setattr(SupabasePgStore, "insert_sos_alert", classmethod(lambda cls, **alert: saved.append(alert)))
    monkeypatch.setattr(sos, "SOS_LOOKUP_WAIT_SEC", 0.1)
    _go_live(monkeypatch, None)

    res = _sos()
    assert [d["guardian_phone"] for d in res.json()["deliveries"]] == [GUARDIAN]
    assert _until(lambda: saved)
    assert [address for address, _ in pushed] == [f"fcm-{GUARDIAN}", f"fcm-{MOM}"]
    assert [d["guardian_phone"] for d in saved[0]["deliveries"]] == [GUARDIAN, MOM] and len(saved) == 1


def test_saving_the_sos_does_not_delay_the_reply(pushed, monkeypatch):
    _known_relatives()
    saved = []

    def slow(cls, **alert):
        time.sleep(1)
        saved.append(alert)

    monkeypatch.setattr(SupabasePgStore, "insert_sos_alert", classmethod(slow))
    _go_live(monkeypatch, None)
    started = time.monotonic()
    assert _sos().status_code == 200
    assert time.monotonic() - started < 0.8
    assert _until(lambda: saved)


def test_remembered_family_follows_every_change(monkeypatch):
    def remembered(sender):
        with monkeypatch.context() as m:
            m.setattr(family_service, "store", _unreachable)
            return sorted(family_service.recipients(sender))

    def _unreachable():
        raise FamilyError(503, "FAMILY_STORE_UNAVAILABLE", "")

    _join(ME, MOM, DAD, KID)
    assert remembered(ME) == [MOM, DAD, KID] and remembered(KID) == [ME, MOM, DAD]
    family_service.mute(MOM, ME, True)
    assert remembered(ME) == [DAD, KID]
    family_service.mute(MOM, ME, False)
    family_service.leave(DAD)
    assert remembered(ME) == [MOM, KID] and remembered(DAD) == []
    family_service.remove(ME, KID)
    assert remembered(ME) == [MOM] and remembered(KID) == []
    family_service.leave(MOM)
    assert remembered(ME) == [] and remembered(MOM) == []


def test_reading_an_old_family_does_not_undo_a_change_made_meanwhile():
    _join(ME, MOM, DAD)
    with family_service._tx() as t:
        t.contacts[ME] = ([MOM, DAD], None)
        family_service.leave(DAD)
    assert family_service._contacts[ME][0] == [MOM]


def test_remembered_browsers_follow_every_change(postgres, monkeypatch):
    def remembered(phone):
        with monkeypatch.context() as m:
            m.setattr(SupabasePgStore, "dsn", classmethod(lambda cls: "postgresql://u@127.0.0.1:1/db"))
            with PgConnectionPool.give_up_after(0):
                return [s["endpoint"] for s in WebPushService.subscriptions(phone)]

    for phone in (MOM, DAD, SISTER):
        _browser(phone)
    assert remembered(MOM) == [f"web-{MOM}"]
    WebPushService.unsubscribe(MOM, f"web-{MOM}")
    WebPushService._drop_endpoint(f"web-{DAD}")
    assert remembered(MOM) == remembered(DAD) == []
    assert remembered(SISTER) == [f"web-{SISTER}"]
    _go_live(monkeypatch, postgres.dsn)
    assert WebPushService.subscriptions(SISTER) == []
    assert remembered(SISTER) == []


def test_twenty_requests_at_once_never_crash(postgres, monkeypatch):
    calls = [
        (200, "post", "/api/v1/verify/entity", {"entity_type": "phone_number", "value": "0900000795"}),
        (401, "post", "/api/v1/auth/login", {"phone": ME, "password": "Password123@"}),
        (401, "get", "/api/v1/reports", None),
        (200, "get", "/api/v1/alerts/nearby", None),
        (200, "get", "/keepalive?db=true", None),
        (200, "post", "/api/v1/verify/post", {"content": "Công an yêu cầu chuyển tiền vào tài khoản 0900000795"}),
    ]

    def run(n):
        for i in range(len(calls)):
            expected, method, url, body = calls[(n + i) % len(calls)]
            res = client.request(method, url, json=body)
            assert res.status_code == expected, f"{url} {res.text}"

    _go_live(monkeypatch, postgres.dsn)
    _within(60, _at_once, 20, run)


def test_same_sos_twice_at_once_is_sent_once(pushed, monkeypatch):
    class Unhurried(dict):
        def get(self, *args):
            found = super().get(*args)
            time.sleep(0.01)
            return found

    monkeypatch.setattr(sos, "_RECENT_SOS_COOLDOWN", Unhurried())
    _known_relatives()
    _go_live(monkeypatch, None)
    codes = _at_once(20, lambda _: _sos().status_code)
    assert sorted(codes) == [200] + [429] * 19
    assert len(pushed) == 4


def test_many_other_sos_do_not_reopen_the_door_for_a_repeat(monkeypatch):
    monkeypatch.setattr(sos, "_RECENT_SOS_COOLDOWN", {f"{n}": time.monotonic() for n in range(1024)})
    assert sos._claim_sos("same") and not sos._claim_sos("same")


def test_same_number_registers_only_once(monkeypatch):
    monkeypatch.setattr(SupabasePgStore, "get_user_by_phone", classmethod(lambda cls, phone, **_: time.sleep(0.05)))
    body = {"full_name": "Người dùng thử", "phone": "0900000794", "password": "Password123@"}
    try:
        codes = _at_once(20, lambda _: client.post("/api/v1/auth/register", json=body).status_code)
    finally:
        auth.USER_STORE.pop("0900000794", None)
    assert sorted(codes) == [201] + [400] * 19


def test_firebase_starts_once_and_everyone_gets_it(monkeypatch):
    started = []

    def initialize(cred):
        time.sleep(0.1)
        started.append(cred)
        return "app"

    monkeypatch.setattr(fcm_service, "firebase_admin", SimpleNamespace(_apps={}, initialize_app=initialize))
    monkeypatch.setattr(fcm_service, "credentials", SimpleNamespace(Certificate=lambda value: value))
    monkeypatch.setattr(FcmAdapter, "_firebase_app", None)
    monkeypatch.setattr(FcmAdapter, "_init_attempted", False)
    monkeypatch.setenv("FIREBASE_SERVICE_ACCOUNT_JSON", "{}")
    assert _at_once(8, lambda _: FcmAdapter.get_firebase_app()) == ["app"] * 8
    assert len(started) == 1


def test_first_messages_checked_at_once_train_the_model_once(monkeypatch):
    runs = []
    train = VietnameseScamMLClassifier._train
    monkeypatch.setattr(VietnameseScamMLClassifier, "_trained", False)
    monkeypatch.setattr(VietnameseScamMLClassifier, "_train", lambda: runs.append(train()))
    text = "Công an yêu cầu chuyển tiền vào tài khoản tạm giữ để điều tra"
    scores = _at_once(8, lambda _: VietnameseScamMLClassifier.predict(text)["scam_probability"])
    assert len(set(scores)) == 1 and len(runs) == 1


def test_opposite_decisions_do_not_overlap(monkeypatch):
    running, most = [], []

    def push(cls, reports, neo4j_driver):
        running.append(1)
        most.append(len(running))
        time.sleep(0.05)
        running.pop()
        return "SYNCED"

    monkeypatch.setattr(OutboxSyncService, "OUTBOX_QUEUE", {
        f"r-{n}": {"type": "REPORT_APPROVAL", "payload": {"report_id": f"r-{n}"}, "sync_status": "FAILED"} for n in range(2)
    })
    monkeypatch.setattr(OutboxSyncService, "_push_approved_reports", classmethod(push))
    token = auth.create_access_token({"sub": "a", "phone": "0900000001", "role": "admin"})
    url, headers = "/api/v1/admin/outbox/retry?force_all=true", {"Authorization": f"Bearer {token}"}
    assert _at_once(4, lambda _: client.post(url, headers=headers).status_code) == [200] * 4
    assert max(most) == 1


def test_cleared_number_is_not_remembered_as_dangerous():
    HotLookupCache.set("pg_blacklist:0900000793", {"dangerous": True})
    cursor = SimpleNamespace(execute=lambda *_: None)
    SupabasePgStore._sync_reported_entity_table(cursor, "phone_number", "0900000793", mark_blacklisted=False)
    assert HotLookupCache.get("pg_blacklist:0900000793") == (False, None)
