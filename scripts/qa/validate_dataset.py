"""Validate QA-1 datasets and PNG evidence assets without network access."""
from __future__ import annotations
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "scripts" / "qa" / "samples"


def no_duplicate_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key: {key}")
        result[key] = value
    return result


def load_json(name):
    path = DATA / name
    if not path.is_file():
        raise FileNotFoundError(path)
    return json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=no_duplicate_keys)


def unique_ids(samples, label):
    ids = [s.get("id") for s in samples]
    if None in ids or len(ids) != len(set(ids)):
        raise ValueError(f"{label}: missing or duplicate sample IDs")


def main() -> int:
    try:
        text = load_json("text_samples.json")
        qr = load_json("vietqr_samples.json")
        ner = load_json("ner_eval_samples.json")
        text_samples = text.get("samples", [])
        qr_samples = qr.get("samples", [])
        ner_samples = ner.get("samples", [])
        unique_ids(text_samples, "text_samples")
        unique_ids(qr_samples, "vietqr_samples")
        unique_ids(ner_samples, "ner_eval_samples")
        labels = {label: sum(s.get("label") == label for s in text_samples) for label in ("SCAM", "CLEAN")}
        valid_qr = sum(s.get("expected_valid") is True for s in qr_samples)
        invalid_qr = sum(s.get("expected_valid") is False for s in qr_samples)
        qr_payloads = set()
        for sample in qr_samples:
            payload = sample.get("qr_payload")
            expected = sample.get("expected")
            if not isinstance(payload, str) or payload in qr_payloads:
                raise ValueError(f"{sample.get('id')}: missing or duplicate QR payload")
            qr_payloads.add(payload)
            if type(sample.get("expected_valid")) is not bool or not isinstance(expected, dict):
                raise ValueError(f"{sample.get('id')}: invalid QR expected fields")
            if not all(k in expected for k in ("bank_bin", "bank_name", "account_number", "amount", "purpose")):
                raise ValueError(f"{sample.get('id')}: missing QR expected field")
            if sample.get("source_type") != "SYNTHETIC":
                raise ValueError(f"{sample.get('id')}: QR fixture must be SYNTHETIC")
            if sample["expected_valid"] and sample.get("label") != "VALID":
                raise ValueError(f"{sample.get('id')}: mismatched QR label")
            if not sample["expected_valid"] and not (sample.get("label") == "INVALID" or str(sample.get("label", "")).startswith("BOUNDARY_")):
                raise ValueError(f"{sample.get('id')}: mismatched QR label")
        for sample in ner_samples:
            expected = sample.get("expected_entities")
            if not isinstance(expected, dict):
                raise ValueError(f"{sample.get('id')}: expected_entities must be an object")
            for key in ("phone_numbers", "bank_accounts", "urls", "social_profiles"):
                if not isinstance(expected.get(key), list):
                    raise ValueError(f"{sample.get('id')}: {key} must be a list")
        image_dir = DATA / "images"
        images = sorted(image_dir.glob("*.png"))
        bad = [p.name for p in images if p.read_bytes()[:8] != b"\x89PNG\r\n\x1a\n"]
        if len(text_samples) < 20 or labels["SCAM"] < 1 or labels["CLEAN"] < 1:
            raise ValueError(f"Text sample count/labels invalid: {len(text_samples)}, {labels}")
        if len(qr_samples) != 500 or valid_qr != 250 or invalid_qr != 250:
            raise ValueError(f"VietQR dataset expected 500 samples (250 valid/250 invalid): got {len(qr_samples)} ({valid_qr}/{invalid_qr})")
        required_images = {
            "receipt_authority_scam.png", "receipt_delivery_scam.png",
            "receipt_rental_scam.png", "receipt_task_scam.png",
            "vietqr_sample_01.png",
        }
        missing = required_images - {p.name for p in images}
        if missing or bad:
            raise ValueError(f"Missing core PNG fixtures={sorted(missing)}, invalid={bad}")
        print("QA-1 DATASET VALIDATION: PASS")
        print(f"Text: {len(text_samples)} samples ({labels['SCAM']} SCAM, {labels['CLEAN']} CLEAN)")
        print(f"VietQR: {len(qr_samples)} samples ({valid_qr} valid, {invalid_qr} invalid)")
        print(f"NER: {len(ner_samples)} controlled samples with entity labels")
        print(f"Images: {len(images)} PNG files; signatures valid")
        print("Note: structural validation only; does not prove label correctness, data authenticity, licensing, or NFR-2 compliance.")
        return 0
    except Exception as exc:
        print(f"QA-1 DATASET VALIDATION: FAIL: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1

if __name__ == "__main__":
    raise SystemExit(main())
