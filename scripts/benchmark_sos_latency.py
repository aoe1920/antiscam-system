import argparse
import json
import statistics
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.services import fcm_service
from backend.app.services.fcm_service import FcmAdapter


def _percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = (len(ordered) - 1) * (pct / 100.0)
    lo = int(idx)
    hi = min(len(ordered) - 1, lo + 1)
    frac = idx - lo
    return ordered[lo] * (1.0 - frac) + ordered[hi] * frac


def _run_mock_benchmark(iterations: int, normal_ms: float, slow_one_ms: float) -> Dict[str, Any]:
    guardians = [
        {"guardian_phone": f"090000020{i}", "is_confirmed": True, "can_receive_sos": True}
        for i in range(1, 6)
    ]
    known_devices = {
        g["guardian_phone"]: [{"fcm_token": f"mock_tok_guardian_{i}", "device_state": "ONLINE"}]
        for i, g in enumerate(guardians, 1)
    }

    orig_firebase = FcmAdapter._firebase
    orig_send = fcm_service.messaging.send if fcm_service.messaging is not None else None
    orig_messaging = fcm_service.messaging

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
            if slow_one_ms > 0 and msg.token.endswith("_5"):
                time.sleep(slow_one_ms / 1000.0)
                raise RuntimeError("simulated slow failing guardian token")
            time.sleep(normal_ms / 1000.0)
            return f"mock_msg_{msg.token}"

    def _run_burst(with_slow_failure: bool) -> List[float]:
        timings: List[float] = []
        nonlocal slow_one_ms
        saved = slow_one_ms
        slow_one_ms = saved if with_slow_failure else 0.0
        try:
            for idx in range(iterations):
                t0 = time.perf_counter()
                deliveries = FcmAdapter.dispatch_sos(
                    alert_id=f"bench_{idx}",
                    guardians=guardians,
                    payload={"user_id": "0900000200", "suspicious_entity": "0900000999", "credit_score": 10.0},
                    known_devices=known_devices,
                )
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                expected_sent = 4 if with_slow_failure else 5
                actual_sent = sum(1 for d in deliveries if d["delivery_status"] == "SENT")
                if actual_sent != expected_sent:
                    raise RuntimeError(f"Expected {expected_sent} SENT deliveries, got {actual_sent}")
                timings.append(elapsed_ms)
        finally:
            slow_one_ms = saved
        return timings

    FcmAdapter._firebase = classmethod(lambda cls: object())
    fcm_service.messaging = _FakeMessaging
    try:
        normal_timings = _run_burst(with_slow_failure=False)
        slow_timings = _run_burst(with_slow_failure=True)
    finally:
        FcmAdapter._firebase = orig_firebase
        fcm_service.messaging = orig_messaging
        if orig_messaging is not None and orig_send is not None:
            orig_messaging.send = orig_send

    return {
        "mode": "MOCK-FCM (simulated network latency)",
        "iterations": iterations,
        "normal_5_guardians": {
            "p50_ms": round(_percentile(normal_timings, 50), 2),
            "p95_ms": round(_percentile(normal_timings, 95), 2),
            "max_ms": round(max(normal_timings), 2),
            "mean_ms": round(statistics.mean(normal_timings), 2),
        },
        "four_normal_one_slow_failing": {
            "p50_ms": round(_percentile(slow_timings, 50), 2),
            "p95_ms": round(_percentile(slow_timings, 95), 2),
            "max_ms": round(max(slow_timings), 2),
            "mean_ms": round(statistics.mean(slow_timings), 2),
        },
    }


def _run_url_benchmark(url: str, iterations: int) -> Dict[str, Any]:
    parsed = urlsplit(url)
    host = (parsed.hostname or "").lower()
    if host not in ("localhost", "127.0.0.1", "::1"):
        raise ValueError(f"Refusing non-loopback target '{host}' in local benchmark mode.")
    endpoint = url.rstrip("/") + "/api/v1/sos/trigger"
    timings: List[float] = []
    for idx in range(iterations):
        body = json.dumps(
            {
                "user_id": "0900000200",
                "suspicious_entity": f"09000009{idx % 10}{idx % 10}",
                "credit_score": 10.0,
                "incident_type": "HIGH_RISK_CALL_OR_TRANSFER",
            }
        ).encode("utf-8")
        req = urllib.request.Request(endpoint, data=body, headers={"Content-Type": "application/json"})
        t0 = time.perf_counter()
        with urllib.request.urlopen(req, timeout=10.0) as resp:
            resp.read()
        timings.append((time.perf_counter() - t0) * 1000.0)
    return {
        "mode": f"LOCAL UVICORN ({endpoint})",
        "iterations": iterations,
        "local_http": {
            "p50_ms": round(_percentile(timings, 50), 2),
            "p95_ms": round(_percentile(timings, 95), 2),
            "max_ms": round(max(timings), 2),
            "mean_ms": round(statistics.mean(timings), 2),
        },
    }


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Benchmark parallel SOS dispatch latency for 5 guardians.")
    parser.add_argument("--iterations", type=int, default=30)
    parser.add_argument("--normal-ms", type=float, default=100.0)
    parser.add_argument("--slow-one-ms", type=float, default=400.0)
    parser.add_argument("--url", default=None, help="Optional local loopback uvicorn base URL.")
    args = parser.parse_args(argv)

    result = _run_url_benchmark(args.url, args.iterations) if args.url else _run_mock_benchmark(
        iterations=args.iterations,
        normal_ms=args.normal_ms,
        slow_one_ms=args.slow_one_ms,
    )
    print(f"[MODE: {result['mode']}] iterations={result['iterations']}")
    for section in ("normal_5_guardians", "four_normal_one_slow_failing", "local_http"):
        if section in result:
            s = result[section]
            print(f"  {section}: p50={s['p50_ms']}ms p95={s['p95_ms']}ms max={s['max_ms']}ms mean={s['mean_ms']}ms")
    print(
        "NOTE (7.2-4): Render cold-start latency is NOT measured by this offline benchmark "
        "and must be measured separately against the real deployed Render server after idle wake-up."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
