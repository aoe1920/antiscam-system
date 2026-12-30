"""Run SmartGuard QA-1 API checks against the deployed Render backend.

Uses only Python standard library. Run from the project root.
This script DOES NOT call /reports/submit, auth, moderation, PostgreSQL, or Neo4j.
POST /verify/post may append rows to lookup_history on the backend.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

DEFAULT_API_BASE = "https://smartguard-hcmus-api.onrender.com/api/v1"
SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
TEXT_FILE = ROOT / "scripts" / "qa" / "samples" / "text_samples.json"
QR_FILE = ROOT / "scripts" / "qa" / "samples" / "vietqr_samples.json"
IMAGE_DIR = ROOT / "scripts" / "qa" / "samples" / "images"
EXPECTED_IMAGES = [
    "receipt_rental_scam.png",
    "receipt_task_scam.png",
    "receipt_authority_scam.png",
    "receipt_delivery_scam.png",
]
QR_IMAGE = "vietqr_sample_01.png"


def json_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False).encode("utf-8")


def http_request(url: str, method: str = "GET", body: bytes | None = None,
                 headers: dict[str, str] | None = None, timeout: float = 90.0) -> dict[str, Any]:
    req = Request(url, data=body, headers=headers or {}, method=method)
    started = time.perf_counter()
    try:
        with urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            status = resp.status
            response_headers = dict(resp.headers.items())
    except HTTPError as exc:
        raw = exc.read()
        status = exc.code
        response_headers = dict(exc.headers.items()) if exc.headers else {}
    except (URLError, TimeoutError, OSError) as exc:
        return {
            "http_status": None,
            "body": None,
            "headers": {},
            "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
            "transport_error": f"{type(exc).__name__}: {exc}",
        }
    elapsed = round((time.perf_counter() - started) * 1000, 2)
    text = raw.decode("utf-8", errors="replace")
    try:
        parsed = json.loads(text) if text else None
    except json.JSONDecodeError:
        parsed = {"_raw_text": text[:4000]}
    return {
        "http_status": status,
        "body": parsed,
        "headers": response_headers,
        "elapsed_ms": elapsed,
        "transport_error": None,
    }


def post_json(url: str, payload: dict[str, Any], timeout: float) -> dict[str, Any]:
    return http_request(
        url, "POST", json_bytes(payload),
        {"Content-Type": "application/json", "Accept": "application/json"}, timeout,
    )


def post_file(url: str, file_path: Path, timeout: float) -> dict[str, Any]:
    boundary = "----SmartGuardQA1" + uuid.uuid4().hex
    file_data = file_path.read_bytes()
    chunks = [
        f"--{boundary}\r\n".encode(),
        (f'Content-Disposition: form-data; name="image"; filename="{file_path.name}"\r\n').encode(),
        b"Content-Type: image/png\r\n\r\n",
        file_data,
        b"\r\n",
        f"--{boundary}--\r\n".encode(),
    ]
    body = b"".join(chunks)
    return http_request(
        url, "POST", body,
        {"Content-Type": f"multipart/form-data; boundary={boundary}", "Accept": "application/json"}, timeout,
    )


def get_nested_data(resp: dict[str, Any]) -> dict[str, Any]:
    body = resp.get("body")
    if isinstance(body, dict):
        data = body.get("data")
        return data if isinstance(data, dict) else {}
    return {}


def tactics_result(sample: dict[str, Any], resp: dict[str, Any]) -> dict[str, Any]:
    data = get_nested_data(resp)
    expected = set(sample.get("expected_tactics") or [])
    actual = set(data.get("detected_tactics") or [])
    tp = sorted(expected & actual)
    fp = sorted(actual - expected)
    fn = sorted(expected - actual)
    api_ok = resp.get("http_status") == 200 and isinstance(resp.get("body"), dict) and bool(resp["body"].get("success"))
    return {
        "id": sample.get("id"),
        "label": sample.get("label"),
        "http_status": resp.get("http_status"),
        "api_ok": api_ok,
        "expected_tactics": sorted(expected),
        "detected_tactics": sorted(actual),
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "exact_match": expected == actual,
        "risk_level": data.get("risk_level"),
        "credit_score": data.get("credit_score"),
        "extracted_entities": data.get("extracted_entities"),
        "ner_eligible": bool(sample.get("ner_eligible")),
        "x_process_time_ms": resp.get("headers", {}).get("x-process-time-ms") or resp.get("headers", {}).get("X-Process-Time-Ms"),
        "elapsed_ms": resp.get("elapsed_ms"),
        "transport_error": resp.get("transport_error"),
        "response": resp.get("body"),
    }


def qr_result(sample: dict[str, Any], resp: dict[str, Any]) -> dict[str, Any]:
    body = resp.get("body") if isinstance(resp.get("body"), dict) else {}
    data = get_nested_data(resp)
    expected_valid = bool(sample.get("expected_valid"))
    actual_valid = (resp.get("http_status") == 200 and body.get("success") is True)
    expected = sample.get("expected") or {}
    field_checks: dict[str, Any] = {}
    if expected_valid and actual_valid:
        for key in ("bank_bin", "bank_name", "account_number", "amount", "purpose"):
            field_checks[key] = {"expected": expected.get(key), "actual": data.get(key), "match": expected.get(key) == data.get(key)}
    elif not expected_valid:
        expected_status = int(expected.get("http_status", 400))
        field_checks["invalid_rejection"] = {
            "expected_http_status": expected_status,
            "actual_http_status": resp.get("http_status"),
            "match": resp.get("http_status") == expected_status,
            "actual_valid": actual_valid,
        }
    value_checks = [v["match"] for v in field_checks.values() if isinstance(v, dict) and "match" in v]
    correct = bool(resp.get("http_status") == (200 if expected_valid else int(expected.get("http_status", 400))))
    if expected_valid:
        correct = correct and bool(value_checks) and all(value_checks)
    else:
        correct = correct and all(value_checks)
    spec_query = {}
    for key in ("spec_query_amount", "spec_query_purpose"):
        if key in expected:
            spec_query[key] = expected[key]
    if spec_query:
        spec_query["note"] = "Spec URL query parameters; parser contract expected fields remain those in expected.amount/purpose."
    return {
        "id": sample.get("id"),
        "label": sample.get("label"),
        "expected_valid": expected_valid,
        "actual_accepted": actual_valid,
        "http_status": resp.get("http_status"),
        "expected_http_status": 200 if expected_valid else int(expected.get("http_status", 400)),
        "field_checks": field_checks,
        "correct": correct,
        "spec_query_observation": spec_query or None,
        "response": resp.get("body"),
        "elapsed_ms": resp.get("elapsed_ms"),
        "x_process_time_ms": resp.get("headers", {}).get("x-process-time-ms") or resp.get("headers", {}).get("X-Process-Time-Ms"),
        "transport_error": resp.get("transport_error"),
    }


def hamming_hex(a: str, b: str) -> int:
    return (int(a, 16) ^ int(b, 16)).bit_count()


def local_phash_boundary_checks() -> list[dict[str, Any]]:
    base = 0
    rows = []
    for distance in (0, 1, 10, 11, 64):
        other = (1 << distance) - 1 if distance < 64 else (1 << 64) - 1
        dist = hamming_hex(f"{base:016x}", f"{other:016x}")
        rows.append({"target_distance": distance, "measured_distance": dist, "within_threshold_10": dist <= 10})
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description="Automated SmartGuard QA-1 API test runner")
    parser.add_argument("--base-url", default=DEFAULT_API_BASE, help="API base URL including /api/v1")
    parser.add_argument("--timeout", type=float, default=90.0)
    parser.add_argument("--pause", type=float, default=0.4, help="Delay between requests in seconds")
    parser.add_argument("--confirm-render-side-effects", action="store_true",
                        help="Confirm that /verify/post can append lookup_history rows on the deployed backend")
    parser.add_argument("--allow-external-service-calls", action="store_true",
                        help="Acknowledge that backend configuration may send some test text/URLs to Gemini or Google Safe Browsing")
    parser.add_argument("--skip-text", action="store_true")
    parser.add_argument("--skip-vietqr", action="store_true")
    parser.add_argument("--skip-images", action="store_true")
    args = parser.parse_args()

    if not args.confirm_render_side_effects and not args.skip_text:
        print("STOP: /verify/post ghi lịch sử kiểm chứng (LookupRepository.save; có thể ghi PostgreSQL/Supabase).")
        print("Nếu chấp nhận tạo khoảng 32 bản ghi lookup_history, chạy lại với --confirm-render-side-effects.")
        print("Không có request nào được gửi.")
        return 2
    if not args.allow_external_service_calls and not args.skip_text:
        print("STOP: Backend có thể gọi Gemini và Google Safe Browsing tùy cấu hình Render.")
        print("Chỉ tiếp tục nếu chấp nhận nội dung mẫu/URL được gửi tới dịch vụ ngoài; dùng --allow-external-service-calls.")
        print("Không có request nào được gửi.")
        return 2

    root = ROOT
    text_path = TEXT_FILE
    qr_path = QR_FILE
    image_dir = IMAGE_DIR
    if not args.skip_text and not text_path.is_file():
        print(f"Không tìm thấy {text_path}. Kiểm tra lại cấu trúc scripts/qa/samples trong repository.")
        return 2
    if not args.skip_vietqr and not qr_path.is_file():
        print(f"Không tìm thấy {qr_path}. Kiểm tra lại cấu trúc scripts/qa/samples trong repository.")
        return 2

    timestamp = datetime.now().astimezone().strftime("%Y%m%d_%H%M%S")
    out_dir = SCRIPT_DIR / "results"
    out_dir.mkdir(exist_ok=True)
    results: dict[str, Any] = {
        "run_timestamp_local": datetime.now().astimezone().isoformat(),
        "api_base": args.base_url.rstrip("/"),
        "note": "Render API batch run. /verify/post may append lookup_history rows. No reports/auth/moderation/DB-admin writes are performed by this script.",
        "health": None,
        "text_tests": [],
        "vietqr_tests": [],
        "qr_image_test": None,
        "phash_tests": [],
        "local_phash_boundary_checks": local_phash_boundary_checks(),
    }

    host = args.base_url.rstrip("/").split("/api/v1")[0]
    print("[0] Kiểm tra /health ...")
    health = http_request(host + "/health", timeout=args.timeout)
    results["health"] = health
    if health.get("http_status") != 200:
        print("Backend /health không trả HTTP 200. Dừng để tránh gửi batch vào môi trường chưa sẵn sàng.")
        save_outputs(results, out_dir, timestamp)
        return 1
    print("    Backend health: HTTP 200")

    if not args.skip_text:
        dataset = json.loads(text_path.read_text(encoding="utf-8"))
        samples = dataset.get("samples", [])
        print(f"[1] Kiểm thử /verify/post: {len(samples)} mẫu")
        for i, sample in enumerate(samples, 1):
            payload = {
                "content": sample.get("content", ""),
                "image_hashes": [],
                "qr_payloads": [],
                "phone_numbers": [],
                "bank_accounts": [],
            }
            resp = post_json(args.base_url.rstrip("/") + "/verify/post", payload, args.timeout)
            row = tactics_result(sample, resp)
            results["text_tests"].append(row)
            print(f"    [{i:02d}/{len(samples)}] {sample.get('id')}: HTTP {row['http_status']} | tactics expected={row['expected_tactics']} actual={row['detected_tactics']} | exact={'PASS' if row['exact_match'] else 'FAIL'}")
            time.sleep(max(0.0, args.pause))

    if not args.skip_vietqr:
        qr_dataset = json.loads(qr_path.read_text(encoding="utf-8"))
        samples = qr_dataset.get("samples", [])
        print(f"[2] Kiểm thử /verify/vietqr: {len(samples)} mẫu")
        for i, sample in enumerate(samples, 1):
            resp = post_json(args.base_url.rstrip("/") + "/verify/vietqr", {"qr_payload": sample.get("qr_payload", "")}, args.timeout)
            row = qr_result(sample, resp)
            results["vietqr_tests"].append(row)
            print(f"    [{i:02d}/{len(samples)}] {sample.get('id')}: HTTP {row['http_status']} | expected_valid={row['expected_valid']} actual_accepted={row['actual_accepted']} | {'PASS' if row['correct'] else 'FAIL'}")
            time.sleep(max(0.0, args.pause))

    if not args.skip_images:
        print("[3] Kiểm thử /verify/qr-image: vietqr_sample_01.png")
        qr_image_path = image_dir / QR_IMAGE
        if qr_image_path.is_file():
            resp = post_file(args.base_url.rstrip("/") + "/verify/qr-image", qr_image_path, args.timeout)
            data = get_nested_data(resp)
            expected_payload = None
            expected_valid = None
            if qr_path.is_file():
                qd = json.loads(qr_path.read_text(encoding="utf-8"))
                v09 = next((x for x in qd.get("samples", []) if x.get("id") == "VQR-09"), None)
                if v09:
                    expected_payload = v09.get("qr_payload")
                    expected_valid = v09.get("expected_valid")
            raw_match = data.get("raw_payload") == expected_payload if expected_payload is not None else None
            valid_match = data.get("is_valid") == expected_valid if expected_valid is not None else None
            results["qr_image_test"] = {
                "file": QR_IMAGE, "http_status": resp.get("http_status"),
                "expected_raw_payload": expected_payload,
                "actual_raw_payload": data.get("raw_payload"),
                "raw_payload_exact_match": raw_match,
                "expected_is_valid": expected_valid,
                "actual_is_valid": data.get("is_valid"),
                "validity_match": valid_match,
                "response": resp.get("body"), "elapsed_ms": resp.get("elapsed_ms"),
                "x_process_time_ms": resp.get("headers", {}).get("x-process-time-ms") or resp.get("headers", {}).get("X-Process-Time-Ms"),
                "transport_error": resp.get("transport_error"),
            }
            print(f"    HTTP {resp.get('http_status')} | raw_payload_exact_match={raw_match} | validity_match={valid_match}")
        else:
            results["qr_image_test"] = {"file": QR_IMAGE, "error": f"Missing file: {qr_image_path}"}
            print(f"    THIẾU FILE: {qr_image_path}")
        time.sleep(max(0.0, args.pause))

        print(f"[4] Kiểm thử /verify/image-phash: {len(EXPECTED_IMAGES)} ảnh chứng từ")
        for i, filename in enumerate(EXPECTED_IMAGES, 1):
            path = image_dir / filename
            if not path.is_file():
                row = {"file": filename, "error": "MISSING_FILE"}
            else:
                resp = post_file(args.base_url.rstrip("/") + "/verify/image-phash", path, args.timeout)
                data = get_nested_data(resp)
                row = {
                    "file": filename,
                    "http_status": resp.get("http_status"),
                    "calculated_phash": data.get("calculated_phash"),
                    "is_duplicate_scam_image": data.get("is_duplicate_scam_image"),
                    "min_hamming_distance": data.get("min_hamming_distance"),
                    "matched_report_id": data.get("matched_report_id"),
                    "penalty_score": data.get("penalty_score"),
                    "match_assessment": "INCONCLUSIVE_NO_MATCH_REFERENCE" if data.get("min_hamming_distance") == 64 and data.get("matched_report_id") is None else "RESPONSE_RECORDED_REQUIRES_REFERENCE_GROUND_TRUTH",
                    "response": resp.get("body"),
                    "elapsed_ms": resp.get("elapsed_ms"),
                    "x_process_time_ms": resp.get("headers", {}).get("x-process-time-ms") or resp.get("headers", {}).get("X-Process-Time-Ms"),
                    "transport_error": resp.get("transport_error"),
                }
            results["phash_tests"].append(row)
            print(f"    [{i}/{len(EXPECTED_IMAGES)}] {filename}: HTTP {row.get('http_status')} | pHash={row.get('calculated_phash')} | distance={row.get('min_hamming_distance')}")
            time.sleep(max(0.0, args.pause))

    save_outputs(results, out_dir, timestamp)
    print_summary(results)
    print(f"\nĐã lưu kết quả vào: {out_dir.resolve()}")
    text_rows = results.get("text_tests", [])
    text_tp = sum(len(x.get("tp", [])) for x in text_rows)
    text_fp = sum(len(x.get("fp", [])) for x in text_rows)
    text_fn = sum(len(x.get("fn", [])) for x in text_rows)
    text_f1 = (2 * text_tp) / (2 * text_tp + text_fp + text_fn) if (2 * text_tp + text_fp + text_fn) else 1.0
    text_ok = all(x.get("http_status") == 200 for x in text_rows) and text_f1 >= 0.90
    qr_rows = results.get("vietqr_tests", [])
    qr_ok = all(bool(x.get("correct")) for x in qr_rows)
    img_row = results.get("qr_image_test") or {}
    img_ok = (img_row.get("raw_payload_exact_match") is not False) and (img_row.get("validity_match") is not False) and ("error" not in img_row)
    ph_rows = results.get("phash_tests", [])
    ph_ok = all(x.get("http_status") == 200 and bool(x.get("calculated_phash")) for x in ph_rows)
    return 0 if (text_ok and qr_ok and img_ok and ph_ok) else 1


def save_outputs(results: dict[str, Any], out_dir: Path, timestamp: str) -> None:
    json_path = out_dir / f"api_results_{timestamp}.json"
    csv_path = out_dir / f"api_results_{timestamp}.csv"
    txt_path = out_dir / f"api_summary_{timestamp}.txt"
    json_path.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")

    rows: list[dict[str, Any]] = []
    for x in results.get("text_tests", []):
        rows.append({"type": "TEXT", "id": x.get("id"), "http_status": x.get("http_status"),
                     "expected": ",".join(x.get("expected_tactics", [])),
                     "actual": ",".join(x.get("detected_tactics", [])),
                     "pass": x.get("exact_match"), "elapsed_ms": x.get("elapsed_ms")})
    for x in results.get("vietqr_tests", []):
        rows.append({"type": "VIETQR", "id": x.get("id"), "http_status": x.get("http_status"),
                     "expected": x.get("expected_valid"), "actual": x.get("actual_accepted"),
                     "pass": x.get("correct"), "elapsed_ms": x.get("elapsed_ms")})
    if results.get("qr_image_test"):
        x = results["qr_image_test"]
        rows.append({"type": "QR_IMAGE", "id": x.get("file"), "http_status": x.get("http_status"),
                     "expected": x.get("expected_raw_payload"), "actual": x.get("actual_raw_payload"),
                     "pass": x.get("raw_payload_exact_match"), "elapsed_ms": x.get("elapsed_ms")})
    for x in results.get("phash_tests", []):
        rows.append({"type": "PHASH", "id": x.get("file"), "http_status": x.get("http_status"),
                     "expected": "pHash computed", "actual": x.get("calculated_phash"),
                     "pass": x.get("http_status") == 200 and bool(x.get("calculated_phash")), "elapsed_ms": x.get("elapsed_ms")})
    fieldnames = ["type", "id", "http_status", "expected", "actual", "pass", "elapsed_ms"]
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    text_lines = ["SMARTGUARD QA-1 API TEST SUMMARY", f"Run: {results.get('run_timestamp_local')}", f"API: {results.get('api_base')}", ""]
    text_tests = results.get("text_tests", [])
    if text_tests:
        tp = sum(len(x.get("tp", [])) for x in text_tests)
        fp = sum(len(x.get("fp", [])) for x in text_tests)
        fn = sum(len(x.get("fn", [])) for x in text_tests)
        exact = sum(bool(x.get("exact_match")) for x in text_tests)
        precision = tp / (tp + fp) if tp + fp else None
        recall = tp / (tp + fn) if tp + fn else None
        f1 = 2 * precision * recall / (precision + recall) if precision is not None and recall is not None and precision + recall else None
        clean = [x for x in text_tests if x.get("label") == "CLEAN"]
        clean_fp = sum(bool(x.get("detected_tactics")) for x in clean)
        text_lines += [f"TEXT: {len(text_tests)} samples; exact-match {exact}/{len(text_tests)} ({exact/len(text_tests)*100:.2f}%)",
                       f"Tactic micro: TP={tp}, FP={fp}, FN={fn}, precision={fmt_pct(precision)}, recall={fmt_pct(recall)}, F1={fmt_pct(f1)}",
                       f"CLEAN false-positive samples: {clean_fp}/{len(clean)}", "NER: NOT MEASURABLE as a valid recall/accuracy score; dataset has no positive entity ground-truth examples in ner_eligible samples.", ""]
    qr_tests = results.get("vietqr_tests", [])
    if qr_tests:
        passed = sum(bool(x.get("correct")) for x in qr_tests)
        text_lines.append(f"VIETQR: {passed}/{len(qr_tests)} samples matched expected validity/fields ({passed/len(qr_tests)*100:.2f}%).")
        for x in qr_tests:
            if not x.get("correct"):
                text_lines.append(f"  FAIL {x.get('id')}: HTTP={x.get('http_status')} expected_valid={x.get('expected_valid')} actual_accepted={x.get('actual_accepted')} response={json.dumps(x.get('response'), ensure_ascii=False)}")
        text_lines.append("")
    if results.get("qr_image_test"):
        x = results["qr_image_test"]
        text_lines.append(f"QR IMAGE: HTTP={x.get('http_status')}; payload exact={x.get('raw_payload_exact_match')}; validity matches expected={x.get('validity_match')}.")
        text_lines.append("")
    ph = results.get("phash_tests", [])
    if ph:
        success = sum(x.get("http_status") == 200 and bool(x.get("calculated_phash")) for x in ph)
        text_lines.append(f"PHASH: {success}/{len(ph)} images returned a pHash. Matching accuracy is NOT measurable without approved reference hashes.")
        text_lines.append("")
    text_lines.append("IMPORTANT: NFR-2 overall >=90% is not established by this script unless the PA04 metric definition and adequate independent ground truth support it.")
    txt_path.write_text("\n".join(text_lines), encoding="utf-8")


def fmt_pct(value: float | None) -> str:
    return "N/A" if value is None else f"{value*100:.2f}%"


def print_summary(results: dict[str, Any]) -> None:
    print("\n================ QA-1 SUMMARY ================")
    t = results.get("text_tests", [])
    if t:
        exact = sum(bool(x.get("exact_match")) for x in t)
        tp = sum(len(x.get("tp", [])) for x in t)
        fp = sum(len(x.get("fp", [])) for x in t)
        fn = sum(len(x.get("fn", [])) for x in t)
        p = tp / (tp + fp) if tp + fp else None
        r = tp / (tp + fn) if tp + fn else None
        f = 2*p*r/(p+r) if p is not None and r is not None and p+r else None
        print(f"TEXT: {exact}/{len(t)} exact-match; tactic micro P/R/F1={fmt_pct(p)}/{fmt_pct(r)}/{fmt_pct(f)}")
        clean = [x for x in t if x.get("label") == "CLEAN"]
        print(f"CLEAN false positives: {sum(bool(x.get('detected_tactics')) for x in clean)}/{len(clean)}")
        print("NER score: NOT MEASURABLE (insufficient positive ner_eligible ground truth).")
    q = results.get("vietqr_tests", [])
    if q:
        passed = sum(bool(x.get("correct")) for x in q)
        print(f"VIETQR: {passed}/{len(q)} expected results matched.")
    if results.get("qr_image_test"):
        x = results["qr_image_test"]
        print(f"QR IMAGE: payload exact={x.get('raw_payload_exact_match')}; validity check={x.get('validity_match')}")
    ph = results.get("phash_tests", [])
    if ph:
        print(f"PHASH: {sum(x.get('http_status') == 200 and bool(x.get('calculated_phash')) for x in ph)}/{len(ph)} hashes computed; matching accuracy needs approved reference images.")
    print("Local pHash threshold checks:", results.get("local_phash_boundary_checks"))


if __name__ == "__main__":
    raise SystemExit(main())
