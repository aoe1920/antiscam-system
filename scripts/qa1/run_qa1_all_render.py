#!/usr/bin/env python3
"""Run the existing SmartGuard QA-1 Render API suites in one command.

Place this file in scripts/qa1/ in the antiscam-system repository. The child
runners are in the same folder; datasets are in scripts/demo_samples/.

No third-party Python packages are required. The child test runners write their
own timestamped JSON/CSV/TXT evidence under scripts/qa1/results/ (git-ignored).

Important: this runner deliberately asks for one explicit confirmation because
POST /verify/post may create lookup_history records and the deployed backend
may forward sample text/URLs to configured external services.
It never calls /reports/submit, moderation endpoints, PostgreSQL admin APIs,
or Neo4j write operations.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

DEFAULT_API_BASE = "https://smartguard-hcmus-api.onrender.com/api/v1"


def latest_file(folder: Path, pattern: str, previous: set[Path]) -> Path | None:
    candidates = [p for p in folder.glob(pattern) if p not in previous]
    return max(candidates, key=lambda p: p.stat().st_mtime) if candidates else None


def read_json(path: Path | None) -> dict[str, Any] | None:
    if path is None:
        return None
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else None
    except (OSError, json.JSONDecodeError):
        return None


def run_child(label: str, command: list[str], root: Path) -> int:
    print(f"\n{'=' * 72}\n{label}\n{'=' * 72}", flush=True)
    completed = subprocess.run(command, cwd=root, check=False)
    if completed.returncode != 0:
        print(f"[WARN] {label} kết thúc với mã {completed.returncode}.", flush=True)
    return completed.returncode


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Chạy tự động toàn bộ batch API QA-1 trên Render bằng một lệnh."
    )
    parser.add_argument("--base-url", default=DEFAULT_API_BASE,
                        help="API base URL, mặc định là Render /api/v1")
    parser.add_argument("--timeout", type=float, default=90.0)
    parser.add_argument("--pause", type=float, default=0.4,
                        help="Thời gian nghỉ giữa request; mặc định 0.4 giây")
    parser.add_argument("--yes", action="store_true",
                        help="Bỏ prompt xác nhận; chỉ dùng khi đã đọc rõ tác động bên dưới")
    args = parser.parse_args()

    script_dir = Path(__file__).resolve().parent
    root = script_dir.parents[1]
    full_runner = script_dir / "run_qa1_full_tests.py"
    ner_runner = script_dir / "run_qa1_ner_render.py"
    datasets = [
        root / "scripts" / "demo_samples" / "text_samples.json",
        root / "scripts" / "demo_samples" / "vietqr_samples.json",
        root / "scripts" / "demo_samples" / "ner_eval_samples.json",
        root / "scripts" / "demo_samples" / "images" / "vietqr_sample_01.png",
    ]
    required = [full_runner, ner_runner, *datasets]
    missing = [str(p.relative_to(root)) for p in required if not p.is_file()]
    if missing:
        print("Không tìm thấy các file cần thiết:")
        for item in missing:
            print(f"  - {item}")
        print("Kiểm tra lại scripts/qa1 và scripts/demo_samples trong repository.")
        return 2

    print("SMARTGUARD QA-1 – AUTOMATED RENDER TEST RUN")
    print(f"API: {args.base_url.rstrip('/')}")
    print("Batch dự kiến:")
    print("  - GET /health: 1 request")
    print("  - POST /verify/post: 48 requests (32 mẫu text + 16 mẫu NER)")
    print("  - POST /verify/vietqr: 10 requests")
    print("  - POST /verify/qr-image: 1 request")
    print("  - POST /verify/image-phash: 4 requests")
    print("Tổng cộng dự kiến: 64 HTTP requests; không gọi submit/approve report.")
    print("Lưu ý tác động:")
    print("  1. /verify/post có thể ghi khoảng 48 dòng lookup_history trên backend.")
    print("  2. Tùy cấu hình Render, text/URL mẫu có thể được gửi tới Gemini hoặc Google Safe Browsing.")
    print("  3. Script không sửa dữ liệu report, không duyệt report và không ghi trực tiếp Neo4j.")

    if not args.yes:
        try:
            answer = input("\nĐã hiểu và chấp nhận các tác động trên? Gõ CHAY QA1 để bắt đầu: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nĐã hủy. Chưa gửi request nào.")
            return 2
        if answer != "CHAY QA1":
            print("Không xác nhận. Đã hủy và chưa gửi request nào.")
            return 2

    out_dir = script_dir / "results"
    out_dir.mkdir(exist_ok=True)
    before_api = set(out_dir.glob("qa1_api_results_*.json"))
    before_ner = set(out_dir.glob("ner_render_results_*.json"))
    started = datetime.now().astimezone()

    common = ["--base-url", args.base_url, "--timeout", str(args.timeout), "--pause", str(args.pause)]
    api_command = [
        sys.executable, str(full_runner), *common,
        "--confirm-render-side-effects", "--allow-external-service-calls",
    ]
    ner_command = [
        sys.executable, str(ner_runner), *common,
        "--confirm-render-side-effects", "--allow-external-service-calls",
    ]

    api_exit = run_child("SUITE 1/2 – TEXT + VIETQR + QR IMAGE + PHASH", api_command, root)
    ner_exit = run_child("SUITE 2/2 – NER EVALUATION", ner_command, root)

    api_path = latest_file(out_dir, "qa1_api_results_*.json", before_api)
    ner_path = latest_file(out_dir, "ner_render_results_*.json", before_ner)
    api = read_json(api_path)
    ner = read_json(ner_path)

    summary: dict[str, Any] = {
        "started_at": started.isoformat(),
        "finished_at": datetime.now().astimezone().isoformat(),
        "api_base": args.base_url.rstrip("/"),
        "api_suite_exit_code": api_exit,
        "ner_suite_exit_code": ner_exit,
        "api_result_file": str(api_path.relative_to(root)) if api_path else None,
        "ner_result_file": str(ner_path.relative_to(root)) if ner_path else None,
        "text": None,
        "vietqr": None,
        "qr_image": None,
        "phash": None,
        "ner": None,
        "interpretation": "Các metric được báo cáo riêng; không tự gộp thành một Accuracy NFR-2 duy nhất.",
    }

    if api:
        text_rows = api.get("text_tests", [])
        tp = sum(len(x.get("tp", [])) for x in text_rows)
        fp = sum(len(x.get("fp", [])) for x in text_rows)
        fn = sum(len(x.get("fn", [])) for x in text_rows)
        p = tp / (tp + fp) if tp + fp else 0.0
        r = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * p * r / (p + r) if p + r else 0.0
        qr_rows = api.get("vietqr_tests", [])
        qr_correct = sum(bool(x.get("correct")) for x in qr_rows)
        ph_rows = api.get("phash_tests", [])
        ph_ok = sum(x.get("http_status") == 200 and bool(x.get("calculated_phash")) for x in ph_rows)
        summary["text"] = {
            "samples": len(text_rows), "exact_match": sum(bool(x.get("exact_match")) for x in text_rows),
            "tactic_micro_precision_pct": round(p * 100, 2),
            "tactic_micro_recall_pct": round(r * 100, 2),
            "tactic_micro_f1_pct": round(f1 * 100, 2),
        }
        summary["vietqr"] = {"correct": qr_correct, "total": len(qr_rows),
                              "rate_pct": round(100 * qr_correct / len(qr_rows), 2) if qr_rows else None}
        summary["qr_image"] = api.get("qr_image_test")
        summary["phash"] = {
            "hashes_computed": ph_ok, "images_tested": len(ph_rows),
            "match_accuracy": "NOT MEASURABLE without approved reference hashes",
        }

    if ner:
        summary["ner"] = {
            "samples": ner.get("sample_count"),
            "api_failures": ner.get("api_failures"),
            "exact_sample_match": ner.get("exact_sample_match"),
            "micro": ner.get("micro"),
            "per_entity": ner.get("per_entity"),
        }

    stamp = datetime.now().astimezone().strftime("%Y%m%d_%H%M%S")
    combined_path = out_dir / f"qa1_all_render_summary_{stamp}.json"
    combined_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\n" + "=" * 72)
    print("KẾT QUẢ TỔNG HỢP QA-1")
    print("=" * 72)
    if summary["text"]:
        x = summary["text"]
        print(f"TEXT tactics: {x['samples']} mẫu | exact {x['exact_match']}/{x['samples']} | P/R/F1={x['tactic_micro_precision_pct']:.2f}/{x['tactic_micro_recall_pct']:.2f}/{x['tactic_micro_f1_pct']:.2f}%")
    if summary["vietqr"]:
        x = summary["vietqr"]
        print(f"VIETQR: {x['correct']}/{x['total']} ({x['rate_pct']}%)")
    if summary["ner"]:
        x = summary["ner"]
        m = x.get("micro") or {}
        exact = x.get("exact_sample_match") or {}
        print(f"NER: exact {exact.get('count')}/{exact.get('total')} | Micro P/R/F1={m.get('precision')}/{m.get('recall')}/{m.get('f1')}%")
    if summary["qr_image"]:
        x = summary["qr_image"]
        print(f"QR IMAGE: HTTP={x.get('http_status')} | raw payload exact={x.get('raw_payload_exact_match')} | validity match={x.get('validity_match')}")
    if summary["phash"]:
        x = summary["phash"]
        print(f"PHASH: computed {x['hashes_computed']}/{x['images_tested']} | matching accuracy chưa đo được nếu chưa có reference hashes")

    print("\nFile kết quả:")
    for path in (api_path, ner_path, combined_path):
        if path:
            print(f"  - {path.relative_to(root)}")
    if api_exit or ner_exit or not api or not ner:
        print("\n[WARN] Có suite lỗi hoặc thiếu file kết quả. Kiểm tra log và JSON tương ứng.")
        return 1
    print("\nĐã chạy xong cả hai suite. Đây là kết quả đo, không tự động kết luận NFR-2 đạt >=90%.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
