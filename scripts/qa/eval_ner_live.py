"""Run the controlled QA-1 NER dataset against the deployed SmartGuard API.

Reads scripts/qa/samples/ner_eval_samples.json and calls POST /verify/post.
This creates lookup_history entries on the backend and may invoke Gemini or
Google Safe Browsing depending on the server configuration. Both acknowledgments
are required before the script sends requests.
Uses only the Python standard library.
"""
from __future__ import annotations

import argparse
import csv
import json
import time
import uuid
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
DATASET = ROOT / "scripts" / "qa" / "samples" / "ner_eval_samples.json"
OUT_DIR = SCRIPT_DIR / "results"
ENTITY_TYPES = ("phone_numbers", "bank_accounts", "urls", "social_profiles")
DEFAULT_API_BASE = "https://smartguard-hcmus-api.onrender.com/api/v1"


def send_json(url: str, payload: dict[str, Any], timeout: float) -> dict[str, Any]:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = Request(url, data=body, headers={"Content-Type": "application/json", "Accept": "application/json"}, method="POST")
    started = time.perf_counter()
    try:
        with urlopen(req, timeout=timeout) as response:
            raw, status = response.read(), response.status
            headers = dict(response.headers.items())
    except HTTPError as exc:
        raw, status = exc.read(), exc.code
        headers = dict(exc.headers.items()) if exc.headers else {}
    except (URLError, TimeoutError, OSError) as exc:
        return {"http_status": None, "body": None, "headers": {},
                "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
                "transport_error": f"{type(exc).__name__}: {exc}"}
    try:
        parsed = json.loads(raw.decode("utf-8", errors="replace")) if raw else None
    except json.JSONDecodeError:
        parsed = {"raw": raw.decode("utf-8", errors="replace")[:2000]}
    return {"http_status": status, "body": parsed, "headers": headers,
            "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
            "transport_error": None}


def as_set(value: Any) -> set[str]:
    if value is None:
        return set()
    if not isinstance(value, list):
        raise ValueError(f"Expected list of strings, got {type(value).__name__}")
    return {str(item) for item in value}


def pct(n: int, d: int) -> float:
    return 100.0 * n / d if d else 0.0


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate SmartGuard NER against Render using controlled QA-1 labels")
    parser.add_argument("--base-url", default=DEFAULT_API_BASE, help="API base URL including /api/v1")
    parser.add_argument("--timeout", type=float, default=90.0)
    parser.add_argument("--pause", type=float, default=0.4)
    parser.add_argument("--confirm-render-side-effects", action="store_true",
                        help="Confirm /verify/post may append lookup_history rows")
    parser.add_argument("--allow-external-service-calls", action="store_true",
                        help="Acknowledge that server configuration may send text/URLs to external services")
    args = parser.parse_args()

    if not args.confirm_render_side_effects or not args.allow_external_service_calls:
        print("STOP: No requests were sent.")
        print("This run sends 16 POST /verify/post requests; it may create lookup_history rows and invoke external services.")
        print("Review the effects, then add --confirm-render-side-effects --allow-external-service-calls to proceed.")
        return 2
    if not DATASET.is_file():
        print(f"ERROR: Dataset missing: {DATASET}")
        return 2

    dataset = json.loads(DATASET.read_text(encoding="utf-8"))
    samples = dataset.get("samples")
    if not isinstance(samples, list) or not samples:
        print("ERROR: dataset.samples must be a non-empty list")
        return 2

    counts = {kind: {"tp": 0, "fp": 0, "fn": 0} for kind in ENTITY_TYPES}
    rows: list[dict[str, Any]] = []
    exact_count = 0
    api_failures = 0
    base = args.base_url.rstrip("/")

    print(f"NER Render evaluation: {len(samples)} samples")
    for index, sample in enumerate(samples, 1):
        payload = {
            "content": sample["content"],
            "image_hashes": [],
            "qr_payloads": [],
            "phone_numbers": [],
            "bank_accounts": [],
        }
        response = send_json(f"{base}/verify/post", payload, args.timeout)
        body = response.get("body") if isinstance(response.get("body"), dict) else {}
        data = body.get("data") if isinstance(body.get("data"), dict) else {}
        api_ok = response.get("http_status") == 200 and body.get("success") is True
        actual_entities = data.get("extracted_entities") if isinstance(data.get("extracted_entities"), dict) else {}
        expected_entities = sample.get("expected_entities") or {}
        sample_exact = True
        details: dict[str, Any] = {}
        if not api_ok:
            api_failures += 1
        else:
            for kind in ENTITY_TYPES:
                expected = as_set(expected_entities.get(kind, []))
                actual = as_set(actual_entities.get(kind, []))
                tp = expected & actual
                fp = actual - expected
                fn = expected - actual
                counts[kind]["tp"] += len(tp)
                counts[kind]["fp"] += len(fp)
                counts[kind]["fn"] += len(fn)
                if expected != actual:
                    sample_exact = False
                details[kind] = {
                    "expected": sorted(expected), "actual": sorted(actual),
                    "tp": sorted(tp), "fp": sorted(fp), "fn": sorted(fn),
                }
            if sample_exact:
                exact_count += 1
        rows.append({
            "id": sample.get("id"), "http_status": response.get("http_status"),
            "api_ok": api_ok, "exact_match": sample_exact if api_ok else None,
            "entities": details, "elapsed_ms": response.get("elapsed_ms"),
            "x_process_time_ms": response.get("headers", {}).get("x-process-time-ms") or response.get("headers", {}).get("X-Process-Time-Ms"),
            "transport_error": response.get("transport_error"),
            "response": body,
        })
        status = "API-FAIL" if not api_ok else ("PASS" if sample_exact else "DIFF")
        print(f"[{index:02d}/{len(samples)}] {sample.get('id')}: HTTP {response.get('http_status')} | {status}")
        if args.pause > 0 and index < len(samples):
            time.sleep(args.pause)

    total_tp = sum(counts[k]["tp"] for k in ENTITY_TYPES)
    total_fp = sum(counts[k]["fp"] for k in ENTITY_TYPES)
    total_fn = sum(counts[k]["fn"] for k in ENTITY_TYPES)
    precision = pct(total_tp, total_tp + total_fp)
    recall = pct(total_tp, total_tp + total_fn)
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    metrics = {}
    for kind in ENTITY_TYPES:
        tp, fp, fn = counts[kind]["tp"], counts[kind]["fp"], counts[kind]["fn"]
        p, r = pct(tp, tp + fp), pct(tp, tp + fn)
        metrics[kind] = {**counts[kind], "precision": round(p, 2), "recall": round(r, 2),
                         "f1": round(2*p*r/(p+r), 2) if p+r else 0.0}

    timestamp = datetime.now().astimezone().strftime("%Y%m%d_%H%M%S")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    result = {
        "run_timestamp_local": datetime.now().astimezone().isoformat(),
        "api_base": base, "dataset": str(DATASET.relative_to(ROOT)),
        "dataset_type": dataset.get("dataset_name"),
        "note": "Render run; may append lookup_history. NER metrics apply only to this controlled synthetic set.",
        "sample_count": len(samples), "api_failures": api_failures,
        "exact_sample_match": {"count": exact_count, "total": len(samples), "percent": round(pct(exact_count, len(samples)), 2)},
        "micro": {"tp": total_tp, "fp": total_fp, "fn": total_fn,
                  "precision": round(precision, 2), "recall": round(recall, 2), "f1": round(f1, 2)},
        "per_entity": metrics, "samples": rows,
    }
    json_path = OUT_DIR / f"ner_render_results_{timestamp}.json"
    csv_path = OUT_DIR / f"ner_render_results_{timestamp}.csv"
    txt_path = OUT_DIR / f"ner_render_summary_{timestamp}.txt"
    json_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    with csv_path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=["id", "http_status", "api_ok", "exact_match", "elapsed_ms", "x_process_time_ms", "transport_error"])
        writer.writeheader()
        for row in rows:
            writer.writerow({k: row.get(k) for k in writer.fieldnames})
    summary = [
        "SMARTGUARD QA-1 NER RENDER SUMMARY",
        f"Run: {result['run_timestamp_local']}",
        f"Samples: {len(samples)}; API failures: {api_failures}",
        f"Exact sample match: {exact_count}/{len(samples)} ({pct(exact_count, len(samples)):.2f}%)",
        f"Micro: TP={total_tp}, FP={total_fp}, FN={total_fn}; Precision={precision:.2f}%; Recall={recall:.2f}%; F1={f1:.2f}%",
        "Per entity:",
    ]
    for kind, m in metrics.items():
        summary.append(f"  {kind}: TP={m['tp']} FP={m['fp']} FN={m['fn']} P/R/F1={m['precision']:.2f}%/{m['recall']:.2f}%/{m['f1']:.2f}%")
    summary.append("Caveat: results are limited to this controlled synthetic dataset and do not alone establish overall PA04 NFR-2 compliance.")
    txt_path.write_text("\n".join(summary) + "\n", encoding="utf-8")

    print("\n=== SUMMARY ===")
    print(f"Exact sample match: {exact_count}/{len(samples)} ({pct(exact_count, len(samples)):.2f}%)")
    print(f"Micro P/R/F1: {precision:.2f}%/{recall:.2f}%/{f1:.2f}%")
    print("Per entity:")
    for kind, m in metrics.items():
        print(f"  {kind}: P/R/F1={m['precision']:.2f}%/{m['recall']:.2f}%/{m['f1']:.2f}%")
    print(f"Saved: {json_path}\n       {csv_path}\n       {txt_path}")
    return 0 if (api_failures == 0 and f1 >= 90.0) else 1


if __name__ == "__main__":
    raise SystemExit(main())
