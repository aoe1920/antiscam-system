# Windows CMD — after Batch13 (real local retest NOT_RUN)
Use full QA replacement candidate + cumulative Batch13 overlay into project ROOT. Existing Batch11 fresh-volumes guide still applies (do not delete volumes, confirm local Docker ports and guard). This document supersedes the score expectation in Batch11, not its isolation rules. Stop Uvicorn/Next before importing, use correct venv. Do not run production or real reports/SOS.
```bat
call "%USERPROFILE%\smartguard-qa-venv\Scripts\activate.bat"
set PYTHONUTF8=1
set OPENBLAS_NUM_THREADS=1
set OMP_NUM_THREADS=1
python scripts/qa/prepare_local_dataset.py
python scripts/qa/test_historical_evidence.py -v
python scripts/qa/test_qa_local_pipeline.py -v
python scripts/qa/test_upstream_corpora.py -v
python scripts/qa/test_batch12_quality.py -v
python scripts/qa/test_batch13_quality.py -v
python scripts/qa/import_local_qa.py --dataset full --dry-run
```
48 total evidence/unit tests expected, dry-run 36,611 with 0 real operational graph. No data promoted.
For fresh isolated setup follow LOCAL_SCORING_RETEST_BATCH11.md steps 1–5. Check volume names and existing DB state before using --apply-local. Backend should start via local_env_guard.py --start-backend (fixed 127.0.0.1:18000).
From another CMD at project root, run smoke script:
```bat
python scripts/qa/smoke_local_api.py --dataset full --expect-synthetic-smoke
```
Expected contract: synthetic depth 1/2/3 credit 15/56/68, raw graph 100/80/50, community 60 each, CRITICAL and trigger_sos=true. Unchanged original Backend is expected to fail depth2/3 based on offline route evidence. Preserve actual responses; do NOT modify data/smoke expected to force PASS. The actual live local test must be run after Backend changes; failure before fix confirms rather than invalidates QA.
In browser localhost:3000/verify use synthetic reserved values (via --show-values, do not share historical values). DevTools Network record verify/entity and graph/entity-tree. Compare credit_score, risk_level, graph_depth, penalties, trigger_sos and graph nodes/edges, no SOS button click. Never submit reports, approve real data, click suspected URLs. Verify depth4 and PENDING/collision after Backend owner approves separate synthetic fixture expansion; currently local importer has only 1–3.
Offline harness rerun (separate venv, backend dependencies, requirements.batch12.txt, set flags): python scripts/qa/audit_contract_batch13.py. It uses original route AST with mocked adapters, not DB. Node24+ optional: node scripts/qa/audit_web_projection_batch13.mjs web/src/lib. This mapper check is not full Next/React. Re-run after team fixes, keep pre-fix reports separately before execution. 
