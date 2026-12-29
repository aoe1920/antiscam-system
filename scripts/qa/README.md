# SmartGuard — Data QA package (Batch 13 Closeout)
This full folder is an isolated local QA candidate, not a released threat feed. Do not run legacy live tools or submit production reports.
- [LOCAL_RUN_GUIDE.md](LOCAL_RUN_GUIDE.md): authoritative Windows replacement, validation, fresh local Docker import, API and browser steps.
- [QA_RELEASE_STATUS.md](QA_RELEASE_STATUS.md): scope, data rights and acceptance blockers; do not publish private QA data.
- [BACKEND_HANDOFF_BATCH13.md](reports/historical/BACKEND_HANDOFF_BATCH13.md): score/graph/API defect evidence.
- [BACKEND_HANDOFF_BATCH12.md](reports/historical/BACKEND_HANDOFF_BATCH12.md): bank mapping, NER, VietQR and image evidence.
- [CHECKPOINT_HIST_BATCH13_CLOSEOUT_20261229.md](reports/historical/CHECKPOINT_HIST_BATCH13_CLOSEOUT_20261229.md): latest checkpoint (supersedes earlier run instructions).
The original dataset remains frozen. Audit projections and test outcomes are not approvals. Verify checksums before regeneration; the file manifest represents the received package, not a live workspace. Do not run run_live_suite.py or eval_ner_live.py in this workflow.
