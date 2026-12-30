"""Evaluate SmartGuard's local NLPService NER against controlled synthetic labels.

Run from the SmartGuard repository root:
    python scripts/qa/eval_ner_local.py

This imports local source code and does not call Render, Gemini, Safe Browsing,
PostgreSQL, Supabase, Neo4j, or any external service.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
DATA_PATH = ROOT / "scripts" / "qa" / "samples" / "ner_eval_samples.json"
ENTITY_TYPES = ("phone_numbers", "bank_accounts", "urls", "social_profiles")


def safe_set(value: Any) -> set[str]:
    if value is None:
        return set()
    if not isinstance(value, list):
        raise ValueError(f"Expected list, got {type(value).__name__}")
    return {str(x) for x in value}


def pct(n: int, d: int) -> float:
    return (100.0 * n / d) if d else 0.0


def main() -> int:
    if not DATA_PATH.is_file():
        print(f"ERROR: Dataset not found: {DATA_PATH}", file=sys.stderr)
        return 2

    try:
        from backend.app.services.nlp_service import NLPService
    except Exception as exc:
        print(f"ERROR: Cannot import local NLPService: {type(exc).__name__}: {exc}", file=sys.stderr)
        print("Run this script from the SmartGuard repository root and install backend requirements.", file=sys.stderr)
        return 2

    payload = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    samples = payload.get("samples")
    if not isinstance(samples, list) or not samples:
        print("ERROR: samples must be a non-empty array", file=sys.stderr)
        return 2

    tp = {kind: 0 for kind in ENTITY_TYPES}
    fp = {kind: 0 for kind in ENTITY_TYPES}
    fn = {kind: 0 for kind in ENTITY_TYPES}
    exact = 0
    rows = []

    for sample in samples:
        sample_id = str(sample.get("id", "UNKNOWN"))
        content = sample.get("content")
        expected = sample.get("expected_entities", {})
        if not isinstance(content, str) or not isinstance(expected, dict):
            raise ValueError(f"Invalid content/expected_entities in {sample_id}")

        actual = NLPService.extract_vietnamese_entities(content)
        row_exact = True
        row_metrics = {}
        for kind in ENTITY_TYPES:
            exp = safe_set(expected.get(kind, []))
            got = safe_set(actual.get(kind, []))
            matched = exp & got
            missed = exp - got
            extra = got - exp
            tp[kind] += len(matched)
            fn[kind] += len(missed)
            fp[kind] += len(extra)
            row_metrics[kind] = {"expected": sorted(exp), "actual": sorted(got), "fn": sorted(missed), "fp": sorted(extra)}
            if exp != got:
                row_exact = False
        exact += int(row_exact)
        rows.append({"id": sample_id, "exact_match": row_exact, "entities": row_metrics})

    total_tp = sum(tp.values())
    total_fp = sum(fp.values())
    total_fn = sum(fn.values())
    precision = total_tp / (total_tp + total_fp) if total_tp + total_fp else 0.0
    recall = total_tp / (total_tp + total_fn) if total_tp + total_fn else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if precision + recall else 0.0

    print("SMARTGUARD LOCAL NER EVALUATION (SYNTHETIC CONTROLLED DATA)")
    print(f"Samples: {len(samples)} | exact sample match: {exact}/{len(samples)} ({pct(exact, len(samples)):.2f}%)")
    print("\nPer entity type:")
    for kind in ENTITY_TYPES:
        p = tp[kind] / (tp[kind] + fp[kind]) if tp[kind] + fp[kind] else 0.0
        r = tp[kind] / (tp[kind] + fn[kind]) if tp[kind] + fn[kind] else 0.0
        f = 2 * p * r / (p + r) if p + r else 0.0
        print(f"  {kind}: TP={tp[kind]} FP={fp[kind]} FN={fn[kind]} P/R/F1={p*100:.2f}%/{r*100:.2f}%/{f*100:.2f}%")

    print(f"\nMICRO: TP={total_tp} FP={total_fp} FN={total_fn} P/R/F1={precision*100:.2f}%/{recall*100:.2f}%/{f1*100:.2f}%")
    print("\nPer-sample differences:")
    failures = [r for r in rows if not r["exact_match"]]
    if not failures:
        print("  None")
    for row in failures:
        details = []
        for kind, vals in row["entities"].items():
            if vals["fn"] or vals["fp"]:
                details.append(f"{kind}: FN={vals['fn']} FP={vals['fp']}")
        print(f"  {row['id']}: " + "; ".join(details))

    out_dir = SCRIPT_DIR / "results"
    out_dir.mkdir(exist_ok=True)
    out_path = out_dir / "ner_local_evaluation.json"
    report = {
        "dataset": payload.get("dataset_name"),
        "source_type": payload.get("source_type"),
        "scope": "LOCAL_SOURCE_ONLY_NO_NETWORK",
        "sample_count": len(samples),
        "exact_match_samples": exact,
        "exact_match_rate_pct": round(pct(exact, len(samples)), 2),
        "per_entity": {k: {"tp": tp[k], "fp": fp[k], "fn": fn[k],
                            "precision_pct": round(pct(tp[k], tp[k] + fp[k]), 2),
                            "recall_pct": round(pct(tp[k], tp[k] + fn[k]), 2),
                            "f1_pct": round((2 * tp[k] / (2 * tp[k] + fp[k] + fn[k]) * 100), 2)
                            if (2 * tp[k] + fp[k] + fn[k]) else 0.0}
                       for k in ENTITY_TYPES},
        "micro": {"tp": total_tp, "fp": total_fp, "fn": total_fn,
                  "precision_pct": round(precision * 100, 2),
                  "recall_pct": round(recall * 100, 2),
                  "f1_pct": round(f1 * 100, 2)},
        "rows": rows,
        "limitations": [
            "Synthetic controlled samples only; not representative of real-world scam traffic.",
            "Measures current local NLPService source, not the deployed Render version.",
            "Does not establish PA04 NFR-2 overall compliance."
        ]
    }
    out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSaved: {out_path}")
    return 0 if f1 >= 0.90 else 1


if __name__ == "__main__":
    raise SystemExit(main())
