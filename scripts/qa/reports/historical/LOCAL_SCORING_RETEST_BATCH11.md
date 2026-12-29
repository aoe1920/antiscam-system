# Batch11 — Local scoring retest (Windows CMD, NOT_RUN)
Do not execute until the full QA candidate and Batch11 patch are restored and verified. User/team confirm the target is the isolated QA Docker project, NOT production. No .env, no SOS actions, no Git commit/push. Old QA data must remain preserved. 
1. Stop Uvicorn and Next.js with Ctrl+C in their own CMD windows. Start Docker Desktop, inspect `docker ps` and `docker volume ls`. Confirm the QA project and its previous volume names. If batch11 volume names already exist, stop and inspect them, do not delete or overwrite.
2. From root project CMD, run:
```bat
call "%USERPROFILE%\smartguard-qa-venv\Scripts\activate.bat"
set PYTHONUTF8=1
set OPENBLAS_NUM_THREADS=1
set OMP_NUM_THREADS=1
python scripts/qa/prepare_local_dataset.py
python scripts/qa/test_historical_evidence.py -v
python scripts/qa/test_upstream_corpora.py -v
python scripts/qa/test_qa_local_pipeline.py -v
python scripts/qa/import_local_qa.py --dataset full --dry-run
```
Expect 16,7,8 tests and 36,611 dry-run staging rows. Operational real graph 0/0, no approval.
3. After confirmation that old volumes should remain untouched, stop old QA containers (NO -v) then start with new named QA volumes:
```bat
docker compose -p smartguard_qa_local -f scripts/qa/local/compose.qa.yml down
docker compose -p smartguard_qa_local -f scripts/qa/local/compose.qa.yml -f scripts/qa/local/compose.qa.batch11.yml up -d
docker compose -p smartguard_qa_local -f scripts/qa/local/compose.qa.yml -f scripts/qa/local/compose.qa.batch11.yml ps
```
No previous production or non-QA containers should be stopped. Confirm ports 15432, 17687, 17474 loopback and healthy postgres. Inspect mounted volume names with docker inspect; if they are not the new QA names, stop before import. 
4. Initialize and import:
```bat
python scripts/qa/local_env_guard.py --initialize
python scripts/qa/import_local_qa.py --dataset full --apply-local --confirm-isolated-local --synthetic-smoke
```
Expected only: staging 36,611, real graph 0/0, synthetic 4 nodes/3 edges, no real data in public lookup tables and no production approvals. If guard refuses, do not bypass. Preserve logs.
5. Start backend in same CMD (keep open):
```bat
python scripts/qa/local_env_guard.py --start-backend
```
6. New CMD at root:
```bat
call "%USERPROFILE%\smartguard-qa-venv\Scripts\activate.bat"
set PYTHONUTF8=1
python scripts/qa/smoke_local_api.py --dataset full --expect-synthetic-smoke
```
Expected historical no graph edges and historical phone/bank score 100 SAFE, synthetic 1/2/3 hops = scores 15/68/80 with raw graph penalties 100/80/50 and CRITICAL under default config. Score mismatch means investigate settings/backend, not alter data to pass. Verify graph response approved synthetic report and matching graph paths. Not a real complaint or crime finding, do not click SOS. Actual API/runtime status NOT_RUN until this command passes. 
7. Start original Web as in previous LOCAL_RUN_GUIDE, use only localhost:3000 with backend http://127.0.0.1:18000. Inspect Network response, graph and visible score/penalty; do not click SOS, report submission or admin approvals. Do not use real URLs as clickable targets. Save screen/logs with sensitive data redacted. Android still NOT_RUN. Test synthetic values using --show-values and clearly mark them test-only.
8. To stop new local environment: Ctrl+C Uvicorn/Next.js; docker compose with BOTH -f files and down (without -v), preserves new volumes too. Do not commit until evidence, rights, score/defaults and local API/UI checks are reviewed. 
