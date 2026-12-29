# SmartGuard QA-only three-tier addon

This addon is for QA-1/QA-2/PA04 offline evaluation and demo preparation, not a scam blacklist.

- URL candidates are source-listed, **not independently verified Vietnam scams**.
- SMS labels are source labels, **not human-adjudicated gold**.
- QR and Graph are **SYNTHETIC** test fixtures.
- Real case references are metadata only; review rights before reuse.
- Personal phone records are deliberately excluded from the shareable repository addon.
- `A_approved_web_iocs.jsonl` is empty by design.
- No production writes or backend/web/mobile modifications.

Run from repository root: `python scripts/qa/validate_dataset.py` and `python scripts/qa/validate_vn_three_tier.py`.
The PA04 requirements for 200 human-labeled NER, 100 human-labeled QR and 300 tactic posts **are not met** by synthetic fixtures or unreviewed SMS.
