# SMARTGUARD — Bàn giao Batch13 (29/12/2026)
**Checkpoint hiện tại HIST-20261229-13. QA offline audit handoff candidate; release/UAT BLOCKED.**

Use full QA replacement candidate + cumulative Batch13 ZIP at project root. Do NOT replace QA with patch only. Batch13 is a handoff milestone, not final production package. Read delta first; it overrides earlier Batch12/B11 claims.

# HIST-20261229-13 — cumulative QA audit handoff candidate
Status: offline audit substantially complete, release/UAT BLOCKED on team fixes/review. No production approve, no Git commit/push. Scratch not a Git working tree; branch on user PC qa-data-collector must be confirmed. User final approval.
- Parent Batch12 196/196 SHA match and CRC; 122/122 raw files identical to frozen candidate; 52/52 backend/init files present match Project Source ZIP, no changes except scripts/qa. Original TS source copies outside working tree verified 4 files by SHA.
- All 250 historical cases /1013 edges reviewed for role; 194 candidates unsigned, 0 approved, 0 scoring enabled. 414 phone,649 bank,1743 URL, 36,611 staging dry-run. 308 STK runtime mapping holds of 649; no backend fix. 7 alternate IOC holds have prior same-source evidence, original URL paths still not independently recovered at B11; not re-audited in B13. 100 qa_real rights still HOLD, no new source file evidence; no automatic blacklist.
- PhishVN source archive recovered from Library libfile_f289b28812b08191ab33577d95aa4cab, archive SHA 4c610431fd275d8348695653eeacdece861dc7dc65ab09a2068d519247988968, CRC and 14/14 manifest verified; CSV 53,116 records. All 19,627 addon rows exact for ID/URL/normalized/host/phishing label/observations incl dates etc; 2559 tinnhiemmang,17068 chongluadao. 1671 main links previously exact crossmatched. CC BY 4.0 declared by archive; attribution required; provenance is not current phishing verification or approval. Prior upstream summary field BLOCKED_NO_ORIGINAL_ARCHIVE is historical B11 evidence superseded by phishvn_archive_batch13.json, not silently rewritten.
- AI1_TEXT_PACKAGE_REV5_1 (1)(3).zip Library libfile_cf0a70b502e88191a71bda09fddee3fa (internal revision 2.5.1, not release approval), SHA 591ebc95a8b8a325747a1053fa9a8357643d493b66bd53a3ed8d2ad14a596e40, CRC +93/93 manifest entries. SMS 2991/2991 exact addon vs normalized, and raw source label/normalized-text SHA trace 2991/2991; 96 masked rows, 1896 CLEAN (source label not gold), 1095 UNKNOWN, 181 potential OTP/privacy review, one source-label conflict group, human gold NOT_VERIFIED. No raw text published by reports.
- Offline ASGI harness (actual unchanged definitions, synthetic DB/cache/lookup adapters; not Neo4j/Postgres/full app): scoring 4/10 acceptance PASS, 6 discrepancy cases (depth 2/3, type/bank collisions, unsupported domain mapped to phone, formatting). CI tests confirm defects accurately; no production writes. Depth1–3 expected 15/56/68 (community 60) CRITICAL; actual 15 CRITICAL,56 CAUTION,68 CAUTION. Previous B11 QA smoke score 15/68/80 corrected. 500 VietQR HTTP: 424/500 expected, invalid 66 x200 +10 x500, 174 x400. 122 QR image requests incl two negatives 122/122; 105 pHash multipart 105/105 incl one 413. True ImageHash.
- Web mapper actual original functions executed using Node24.24.0, 10/10 exact display fields replayed; browser/React NOT_RUN. Backend defects documented in BACKEND_HANDOFF_BATCH13.md (PA02 FR-3.2/3.3, PA03 ScoringService, PA04 TC-24 and API contract). B12 mapping/NER/VietQR issues remain.
- Regression 48/48 (16+8+7+9+8), QA1 and addon structural PASS, full dry-run 36,611, 0 real operational nodes/edges. Offline test suite passing means evidence invariants only, not release. Docker unavailable in executor so live DB/API/Web/Android NOT_RUN. 
- New scripts audit_contract_batch13.py, audit_phishvn_batch13.py, audit_sms_archive_batch13.py, audit_web_projection_batch13.mjs, test_batch13_quality.py; corrected smoke_local_api.py. Reports/checkpoint only. Tests environment Python 3.12, FastAPI 0.141.1, Starlette 1.6.0, httpx 0.28.1, Pydantic 2.13.4, python-multipart 0.0.32; ImageHash 4.3.2 and OpenCV 4.10.0.84 isolated target.
- Next: Backend owner review and fix, approve account catalog/regex with 7 unresolved formats, verify 194 candidate edges authorized, 100 images rights, SMS label/OTP human review, then fresh Windows local scoring and browser testing, assembly of full QA folder with fresh checksums and scoped Git diff. Batch13 can be last offline data audit before team handoff; final acceptance only after blockers resolved or explicit scoped exclusion. Do not keep repeatedly auditing unchanged holds.


## Prompt phiên tiếp theo
> Tiếp tục từ HIST-20261229-13. Không làm lại 250 vụ/1013 cạnh, 19.627 PhishVN/2.991 SMS đã khớp archive, 649 BIN candidates. Chỉ Data QA; phối hợp Backend xử lý depth2/3 CRITICAL override, typed identity/bank-code, VietQR HTTP 400, NER 89.59%, catalog 308 holds. Check 194 unsigned, 7 IOC, 100 image rights, 1095 UNKNOWN/181 OTP human review. Sau team fixes chạy local DB/API/Web/Android kiểm thử và bàn giao full QA folder, không production/commit tự động. Đọc BACKEND_HANDOFF_BATCH13.md và LOCAL_SCORING_RETEST_BATCH13.md.

---
## Prior Batch12 historical handoff (reference, not latest)
# SMARTGUARD – Bàn giao cho phiên chat mới (29/12/2026)
**Historical baseline: HIST-20261229-12. Superseded by Batch13 delta below.** Không bắt đầu lại từ Full Dataset Audit 28/12.

## 1. Mục tiêu và phạm vi
Quyền phụ trách Data QA, nhánh máy người dùng `qa-data-collector`. Mục tiêu là hoàn tất dataset thật có nguồn, đúng schema backend, dedup, phân loại bằng chứng chính xác, và có đường tích hợp hợp lệ để Backend hiện hữu **tính điểm tín nhiệm, điểm phạt, mức cảnh báo và đồ thị thống nhất**. Không chỉ tăng số lượng hoặc vẽ Graph. Chỉ sửa `scripts/qa/`; không chỉnh Backend, Web, Android, SQL schema, Neo4j schema, collector. Không commit/push/merge tự động, không git add ., không chạm production. User phê duyệt cuối.
- REAL/DERIVED/SYNTHETIC tách rõ, REPORTED/UNKNOWN/VERIFIED tách rõ. Một tin báo, quyết định tố tụng hoặc bản án về quá khứ không chứng minh chủ hiện tại còn lừa đảo.
- Không bịa nguồn, ngày, số liệu, quan hệ, label, license hoặc phê duyệt. Giữ raw frozen; ghi review trong sidecar. Không tự phê duyệt vì có nguồn báo chí.
- Các trường hợp số đổi chủ/SIM thu giữ/hủy, tài khoản bị chiếm đoạt, mượn, giả danh chủ, merchant, dữ liệu mâu thuẫn: hold phù hợp, không tự lan truyền điểm phạt. Số liên hệ cơ quan công an, nạn nhân không phải scam contact. Không mở đích URL nghi độc hại.
- Không đưa dữ liệu cá nhân nhạy cảm, bí mật hay .env lên Git. Kiểm tra quyền sử dụng lại, nguồn và PII trước phát hành.

## 2. File cần lấy (ưu tiên nguồn Project Sources)
1. `antiscam-system-new.zip` (Project Sources; SHA256 `0f0f5319a614352238218e04986553deae0df04a96f318198cdf3bb5b8cd596d`). **Đã đối chiếu checksum tại Batch06; working copy giữ nguyên frozen raw.** ZIP chứa root antiscam-system-new. Đọc backend và docs trước đề xuất sửa. Nếu môi trường cũ còn: `/workspace/scratch/7399acee7ccd/project_sources/01-antiscam-system-new.zip`. Không giả định đường dẫn còn tồn tại phiên mới.
2. `SmartGuard_QA_Replacement_Local_Candidate_20261229.zip` (Library ID `libfile_f0a4bddb1a188191b2da105fb678ffec`): toàn bộ folder qa trước đợt historical audit. Dùng thư mục qa trong ZIP làm `scripts/qa/` của bản scratch. Không dùng làm release production.
3. `SmartGuard_Historical_Evidence_Audit_Batch12_20261229.zip`: patch tích lũy mới nhất, chứa các batch 01–12, script QA, inventory, manual source rows, candidate manifest, logs và báo cáo này. Tìm Library theo tên chính xác. Overlay patch vào ROOT dự án scratch. Không replace toàn bộ QA chỉ bằng ZIP patch này.
4. Bản Batch07 (Library ID `libfile_17be63c3432c8191aaa1e778482ecceb`) nếu cần đối chiếu trước Batch08. Không cần áp dụng tuần tự Batch02–09 vì Batch12 tích lũy.
5. Nếu môi trường cũ còn: working tree `historical_stage/antiscam-system-new/`, prior complete QA `final_stage/antiscam-system-new/scripts/qa/`. Working tree không có .git; kiểm tra git trên máy user trước khi sửa/commit. File raw gốc 122/122 SHA match.

## 3. Đối chiếu yêu cầu PA01–PA04
Đã xác minh trực tiếp các dòng sau trong Project Source ZIP tại Batch06:
- PA01_PROPOSAL.md dòng 102,134–136: điểm 0–100, điểm phạt đa tiêu chí, phân tầng rủi ro; dòng 130 chức năng khiếu nại/khôi phục điểm.
- PA02_ANALYSIS.md dòng 203 FR-5.2: quản trị viên thẩm định chứng từ trước nạp vi phạm Neo4j để tránh đầu độc.
- PA03_DESIGN.md dòng 557,559: chỉ tạo ScamReport hoạt động khi APPROVED; các cạnh quan hệ được admin xác nhận trong luồng duyệt. Dòng 1012–1013 status APPROVED, approved_at bắt buộc. Dòng 1040 shortestPath tối đa 3 bước tới ScamReport APPROVED.
- PA04_TEST_REPORT.md dòng 227 TC-28: kiểm duyệt, nạp node/cạnh không trùng, cảnh báo khu vực. API_CONTRACT.md dòng 136: CRITICAL override cả khi liên kết APPROVED trong 3 bước. SPRINT_GUIDE.md dòng 140 mô tả nạp qua submit và duyệt.
- Không sửa công thức hay thêm enum backend tùy ý. Backend là nguồn tính điểm, frontend hiển thị kết quả, data chuẩn bị bằng chứng. Nhãn historical sidecar không phải backend status.
- Luồng import exploratory trước đây đưa REPORTED report vào graph để test là **không phù hợp invariant operational PA03**. Không rerun importer cũ vào operational store. Batch11 đã thay QA importer, chưa runtime test: giữ evidence staging riêng; graph risk chỉ có authorized APPROVED; không nối held identifiers vào đường dẫn rủi ro. Nếu Backend/FE muốn hiện lịch sử riêng, đưa proposal, không tự sửa.

## 4. Mốc thực tế trên máy Windows của user (bằng chứng log user cung cấp)
- Package PASS 164 file SHA, validator QA-1 PASS (text 1000; NER 500; VietQR 500; 105 PNG), addon PASS nhưng approved IOC 0, PA04 human gold NOT VERIFIED.
- Lỗi Windows cp1258 khi read_text xử lý UTF-8 và SQLite WinError32 khi cleanup đã được khắc phục; 7/7 test pipeline OK. RAM/commit memory gây Neo4j/OpenBLAS và Next webpack cache lỗi. Dùng venv riêng, Docker Desktop, giảm thread. Đã chạy lại thành công.
- Full dry-run 36.611 staging rows; không đồng nghĩa import. User đã chạy baseline và full `--apply-local --confirm-isolated-local --synthetic-smoke`, cả hai LOCAL_IMPORT_COMPLETED. Full API smoke 8/8 PASS, PostgreSQL/Neo4j awake, local backend 127.0.0.1:18000; Web localhost:3000. Sau reboot đã xác nhận Network history 200, entity POST 200, graph GET 200 (CORS OK).
- WEB01: lookup historical phone có Graph (4 node, 3 cạnh ở depth 3), tất cả is_violation false, nhưng verify score 100 SAFE, graph_penalty=0, graph_depth=0. Response có lời cảnh giác chưa có vi phạm. Hai API trả kết quả nhất quán với code chỉ tính approved graph, nhưng graph exploratory không được coi là operational PASS. Không tự đổi REPORTED thành APPROVED. Chưa chứng minh toàn bộ web/Android chạy đúng.
- Synthetic positive test CRITICAL đã PASS ở local trước đợt sửa, **không kích hoạt SOS**. Không thực hiện test SOS thực tế.
- Chưa chạy runtime local sau Batch12; offline tests không chứng minh full hệ thống đã hoạt động.

## 5. Batch12 — tiến độ actual
# Historical Evidence Audit — Batch 12 (29/12/2026)
Cumulative QA-only checkpoint, IN_PROGRESS. Batch11 46/46 SHA and CRC PASS; original project source 52/52 present Backend/init files identical, 122/122 frozen raw samples/datasets identical. Git unavailable in scratch (no .git); no commit/push, no runtime DB writes. 250 cases/1013 edges/194 candidates unchanged; 21 candidate bank runtime mapping blockers, 0 approved.
## Bank
- All 649/649 have institution/BIN candidates (29 distinct). 9 name alias issues resolved at QA projection: BVBank 7 and DongA Bank 2 using official bank announcements/government and matching Casso directory. 29/29 code matches to independently retained AI3 directory snapshot, source SHA 8f18d191e24459d4e395767855781788f8fb7b87df7f02b6371c1a45bbdce1d8. Snapshot retrieved 26/12/2026 10:17:06 UTC; not a current official bank/account lookup. 4 rows mapped to Vikki, snapshot transferSupported false; no assumed current routing.
- 308 runtime holds still: 282 rows/24 missing BINs in original five-bank seed; 26 regex conflicts. 19 conflict rows have bank-specific length evidence (16 BIDV length10, 3 TCB length8/9), 7 still hold format. Reopened original source articles for 7: 6 exact digits with bank context; PDF unavailable this turn, previous Batch10 indexed source retained. Keep digits and historical role, don't infer current control or actual API transfer. 341 seed matches not approvals. All 308 assigned explicit action. Mapping catalog for team review only, regex null; no DB mutation or guessed UUID.
## NER / VietQR / Images
- NER rerun unmodified NLPService all 500: 381 exact, 598 TP/38 FP/101 FN, F1 89.59%; FAIL 90% target. Phone F1 64.41%; 119 mismatches categorized, expected entities text-presence 100%, no raw labels changed. No human gold or production accuracy.
- Main VietQR 500 actual unmodified parser 250 TP/174 TN/76 FP, accuracy 84.8%, 35 valid URL rows/50 field mismatches. Independent QA profile recheck all 500 validity labels matches (not certification full EMVCo); VQR-313 clarification tag length absorbs top-level fields, invalid label correct. 35 extension rows need API contract decision; VQR-02 historical contract deliberately ignores query fields. 76 false-valid parser gaps for team, no label changes.
- Recovered source AI3_QR_GRAPH_PACKAGE_REVISION2_1_1.zip from user's Library; SHA a87b586070a60a026e9ff492f7ceb6585366503ff29d382ac15f953403df8e3d matches original sha256.txt, CRC PASS; 120/120 addon source rows exactly match archived qr_samples.jsonl and 120/120 image SHA match. Copied exact synthetic PNG into normalized/ai3_batch12/images/qr (not raw/addon, manifest with license and hash). Backend decoder executed on all 120 with OpenCV 4.10.0.84; 100 exact decoded, 20 expected undecodable, all 120 outcomes and subsequent parse agreement pass. No bank DB/API, no pooling with main 500.
- True pHash runtime now PASS (ImageHash 4.3.2 in isolated target, Pillow 13.0.0, NumPy 2.3.5, SciPy 1.17.0). 105 PNG Pillow decode, 104 raw hashable, one expected >5MiB rejection; prior normalized derivative actual pHash PASS. 0 byte duplicates, 0 Hamming<=10 pairs among 104 hashable originals, 5/5 boundary controls PASS. Source AI3 archive matches only 5 legacy images; no match to 100 qa_real, rights/provenance still HOLD. No pHash blacklist import.
## Tests, scope, next steps
- Actual tests: historical 16/16, pipeline 8/8, upstream 7/7, Batch12 quality 9/9 =40/40. QA-1 structural and VN three-tier validators PASS; metric FAIL remains visible; not full release. Full dry-run 36,611 original staging rows, no real operational graph (0/0). Recovered QR assets QA-only, not inserted or promoted. No Docker/API/Web/Android runtime after Batch11, NOT_RUN.
- Changed only scripts/qa: prepare_local_dataset.py (documented aliases), normalized/lookup_projection.json, historical candidate manifest/regenerated inventory, new source and runtime audit scripts, requirements.batch12.txt, synthetic archive-exact recovered assets and manifests, logs/handoff. No Backend/Web/Android, no seed SQL, no raw edit.
- Next: use BACKEND_HANDOFF_BATCH12.md to ask Backend owner to resolve catalog/account format and parser/extraction/contract (PA02 FR-5.4, FR-2.3,NFR-2; PA03 EMVCo; PA04 TC13/17). Runtime retest from fresh isolated Batch11 volumes; source provenance rights and authorized approval remain (194 candidates, 7 alternate IOC provenance, original PhishVN independent CSV archived source not checked, SMS review), no automatic real scoring until approval. Final full QA replacement package not released; regenerate full checksum only after signoff.

## 6. Chạy kiểm thử tiếp (Windows CMD, tại ROOT)
- Restore full QA replacement candidate rồi overlay ZIP Batch12 (cumulative 01–12), **không replace QA chỉ bằng checkpoint**. Giữ nguyên raw. Kiểm SHA checkpoint, git branch/status trên máy user. Docker guard và importer staged-only của Batch11 không đổi. Không chạy importer legacy hoặc production.
- Trong venv QA riêng, kiểm dependency; nếu cần kiểm thử tái hiện chính xác Batch12, dùng `python -m pip install -r scripts/qa/requirements.batch12.txt` (không cài global, kiểm pip check; nếu backend dependencies conflict tạo venv offline riêng). 
```bat
set PYTHONUTF8=1
set OPENBLAS_NUM_THREADS=1
set OMP_NUM_THREADS=1
python scripts/qa/prepare_local_dataset.py
python scripts/qa/audit_historical_evidence.py
python scripts/qa/audit_bank_mapping_batch12.py
python scripts/qa/audit_runtime_batch12.py
python scripts/qa/audit_ai3_qr_decode_batch12.py
python scripts/qa/test_batch12_quality.py -v
python scripts/qa/test_historical_evidence.py -v
python scripts/qa/test_qa_local_pipeline.py -v
python scripts/qa/test_upstream_corpora.py -v
python scripts/qa/import_local_qa.py --dataset full --dry-run
```
Generated result logs are dependent on installed versions; if values differ, preserve original evidence and create new report with actual versions. Do not edit expected labels. Recover AI3 source files only if missing, using original archived revision with verified SHA and recover_ai3_qr_batch12.py. Recovered 120 PNG included in patch already.
- Runtime API/Web: see LOCAL_SCORING_RETEST_BATCH11.md; preserve old volumes, no -v; new isolated override; no external URLs clicked, no SOS. Real operational graph 0/0; synthetic depth1–3 expected default scores 15/68/80, penalties 100/80/50, CRITICAL. Test UI actual scores and response, no data outside permissions.
- Backend team issues: BACKEND_HANDOFF_BATCH12.md, bank_catalog_candidate_batch12.json, bank_mapping_inventory_batch12.json, ner_runtime_batch12.json, vietqr_runtime_batch12.json, image_runtime_batch12.json, ai3_qr_decode_batch12.json. These aren't approvals or tool modifications outside Data QA.
- Remaining independent source review: original PhishVN CSV, 7 alternate original source holds, SMS duplicate/label/privacy/human review, 100 qa_real provenance/rights, 194 authorized candidate review. No new raw data or production approval. 
## 7. Prompt sang chat mới
> Tiếp tục SmartGuard Data QA Batch12 ngày 29/12. Restore full QA candidate + overlay checkpoint Batch12, đọc handoff. Đã 250/250 vụ,1013/1013 cạnh,194 review candidates (0 approved), 649/649 BIN candidates nhưng 308 runtime holds (282 thiếu catalog 24 BINs,26 regex gồm 19 có bằng chứng format +7 hold); NER 89.59%, parser VietQR 84.8% với QA reference 500/500, AI3 120 QR ảnh restored/decode 120/120, pHash thật PASS, 100 image rights HOLD; offline regressions 40/40. Raw unchanged, no approval. Tiếp tục giải quyết các blocker và local API/Web synthetic scoring, báo cáo Backend theo PA02/03/04, final QA-only package và hướng dẫn Git khi user phê duyệt. Không tự sửa Backend/Frontend/Android, không chạm production, không commit/push.
