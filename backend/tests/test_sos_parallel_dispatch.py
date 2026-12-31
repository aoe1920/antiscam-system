import logging
import threading
import time

from backend.app.api.v1.endpoints import sos as sos_endpoint
from backend.app.services import fcm_service
from backend.app.services.fcm_service import FcmAdapter
from backend.app.services.web_push_service import WebPushService


def test_fcm_dispatch_runs_in_parallel_and_isolates_slow_failure(monkeypatch, caplog):
    guardians = [
        {"guardian_phone": f"090000070{i}", "is_confirmed": True, "can_receive_sos": True}
        for i in range(1, 6)
    ]
    known_devices = {
        g["guardian_phone"]: [{"fcm_token": f"tok_parallel_{i}", "device_state": "ONLINE"}]
        for i, g in enumerate(guardians, 1)
    }

    active = 0
    max_concurrent = 0
    lock = threading.Lock()

    class _FakeMessaging:
        class UnregisteredError(Exception):
            pass

        class AndroidConfig:
            def __init__(self, **kwargs):
                self.kwargs = kwargs

        class Message:
            def __init__(self, token="", data=None, android=None):
                self.token = token
                self.data = data or {}
                self.android = android

        @staticmethod
        def send(msg, app=None):
            nonlocal active, max_concurrent
            with lock:
                active += 1
                max_concurrent = max(max_concurrent, active)
            try:
                if msg.token.endswith("_5"):
                    time.sleep(0.35)
                    raise RuntimeError("simulated timeout on one guardian")
                time.sleep(0.12)
                return f"ok_{msg.token}"
            finally:
                with lock:
                    active -= 1

    monkeypatch.setattr(FcmAdapter, "_firebase", classmethod(lambda cls: object()))
    monkeypatch.setattr(fcm_service, "messaging", _FakeMessaging)

    with caplog.at_level(logging.INFO, logger=fcm_service.__name__):
        t0 = time.perf_counter()
        deliveries = FcmAdapter.dispatch_sos(
            alert_id="sos_par_01",
            guardians=guardians,
            payload={"user_id": "0900000700", "suspicious_entity": "0900000999", "credit_score": 5.0},
            known_devices=known_devices,
        )
        elapsed = time.perf_counter() - t0

    # Sequential would be 4*0.12 + 0.35 = 0.83s; parallel finishes near ~0.35s.
    assert max_concurrent >= 2
    assert elapsed < 0.70
    assert sum(1 for d in deliveries if d["delivery_status"] == "SENT") == 4
    assert sum(1 for d in deliveries if d["delivery_status"] == "FAILED") == 1

    log_text = caplog.text
    assert "dispatch_ms=" in log_text
    assert "sos_par_01" in log_text
    assert "targets_count=5" in log_text
    assert "sent_count=4" in log_text
    assert "failed_count=1" in log_text
    for g in guardians:
        assert g["guardian_phone"] not in log_text
    assert "0900000700" not in log_text


def test_send_sos_runs_fcm_and_web_push_in_parallel_and_logs_without_phones(monkeypatch, caplog):
    barrier = threading.Barrier(2, timeout=2.0)

    def fake_fcm(**kwargs):
        barrier.wait()
        return [{"guardian_phone": "0900000711", "delivery_status": "SENT"}]

    def fake_web_push(phones, payload, known_subscriptions=None):
        barrier.wait()
        return [{"guardian_phone": "0900000711", "channel": "WEB_PUSH", "delivery_status": "SENT"}]

    monkeypatch.setattr(FcmAdapter, "dispatch_sos", staticmethod(fake_fcm))
    monkeypatch.setattr(WebPushService, "send", staticmethod(fake_web_push))

    alert = {
        "alert_id": "sos_ch_01",
        "user_phone": "0900000710",
        "suspicious_entity": "0900000998",
        "credit_score": 10.0,
        "lat": None,
        "lng": None,
    }
    targets = {
        "sender_name": "Demo",
        "guardians": [{"guardian_phone": "0900000711", "is_confirmed": True, "can_receive_sos": True}],
        "phones": ["0900000711"],
        "devices": {},
        "subscriptions": {},
    }

    with caplog.at_level(logging.INFO, logger=sos_endpoint.__name__):
        deliveries = sos_endpoint._send_sos(alert, targets)

    assert len(deliveries) == 2
    assert "sos_dispatch_ms=" in caplog.text
    assert "sos_ch_01" in caplog.text
    assert "0900000710" not in caplog.text
    assert "0900000711" not in caplog.text
