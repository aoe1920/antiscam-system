# SMARTGUARD – Bàn giao cho phiên chat mới (29/12/2026)
**Checkpoint gần nhất: HIST-20261229-08. Trạng thái IN_PROGRESS, chưa nghiệm thu, chưa được phê duyệt production.** Không bắt đầu lại từ Full Dataset Audit 28/12.

## 1. Mục tiêu và phạm vi
Quyền phụ trách Data QA, nhánh máy người dùng `qa-data-collector`. Mục tiêu là hoàn tất dataset thật có nguồn, đúng schema backend, dedup, phân loại bằng chứng chính xác, và có đường tích hợp hợp lệ để Backend hiện hữu **tính điểm tín nhiệm, điểm phạt, mức cảnh báo và đồ thị thống nhất**. Không chỉ tăng số lượng hoặc vẽ Graph. Chỉ sửa `scripts/qa/`; không chỉnh Backend, Web, Android, SQL schema, Neo4j schema, collector. Không commit/push/merge tự động, không git add ., không chạm production. User phê duyệt cuối.
- REAL/DERIVED/SYNTHETIC tách rõ, REPORTED/UNKNOWN/VERIFIED tách rõ. Một tin báo, quyết định tố tụng hoặc bản án về quá khứ không chứng minh chủ hiện tại còn lừa đảo.
- Không bịa nguồn, ngày, số liệu, quan hệ, label, license hoặc phê duyệt. Giữ raw frozen; ghi review trong sidecar. Không tự phê duyệt vì có nguồn báo chí.
- Các trường hợp số đổi chủ/SIM thu giữ/hủy, tài khoản bị chiếm đoạt, mượn, giả danh chủ, merchant, dữ liệu mâu thuẫn: hold phù hợp, không tự lan truyền điểm phạt. Số liên hệ cơ quan công an, nạn nhân không phải scam contact. Không mở đích URL nghi độc hại.
- Không đưa dữ liệu cá nhân nhạy cảm, bí mật hay .env lên Git. Kiểm tra quyền sử dụng lại, nguồn và PII trước phát hành.

## 2. File cần lấy (ưu tiên nguồn Project Sources)
1. `antiscam-system-new.zip` (Project Sources; SHA256 `0f0f5319a614352238218e04986553deae0df04a96f318198cdf3bb5b8cd596d`). **Đã đối chiếu checksum tại Batch06; working copy giữ nguyên frozen raw.** ZIP chứa root antiscam-system-new. Đọc backend và docs trước đề xuất sửa. Nếu môi trường cũ còn: `/workspace/scratch/7399acee7ccd/project_sources/01-antiscam-system-new.zip`. Không giả định đường dẫn còn tồn tại phiên mới.
2. `SmartGuard_QA_Replacement_Local_Candidate_20261229.zip` (Library ID `libfile_f0a4bddb1a188191b2da105fb678ffec`): toàn bộ folder qa trước đợt historical audit. Dùng thư mục qa trong ZIP làm `scripts/qa/` của bản scratch. Không dùng làm release production.
3. `SmartGuard_Historical_Evidence_Audit_Batch08_20261229.zip`: patch tích lũy mới nhất, chứa các batch 01–08, 4 script QA, inventory, manual source rows, candidate manifest, logs và báo cáo này. Tìm Library theo tên chính xác. Overlay patch vào ROOT dự án scratch. Không replace toàn bộ QA chỉ bằng ZIP patch này.
4. Bản Batch07 (Library ID `libfile_17be63c3432c8191aaa1e778482ecceb`) nếu cần đối chiếu trước Batch08. Không cần áp dụng tuần tự Batch02–07 vì Batch08 tích lũy.
5. Nếu môi trường cũ còn: working tree `historical_stage/antiscam-system-new/`, prior complete QA `final_stage/antiscam-system-new/scripts/qa/`. Working tree không có .git; kiểm tra git trên máy user trước khi sửa/commit. File raw gốc 122/122 SHA match.

## 3. Đối chiếu yêu cầu PA01–PA04
Đã xác minh trực tiếp các dòng sau trong Project Source ZIP tại Batch06:
- PA01_PROPOSAL.md dòng 102,134–136: điểm 0–100, điểm phạt đa tiêu chí, phân tầng rủi ro; dòng 130 chức năng khiếu nại/khôi phục điểm.
- PA02_ANALYSIS.md dòng 203 FR-5.2: quản trị viên thẩm định chứng từ trước nạp vi phạm Neo4j để tránh đầu độc.
- PA03_DESIGN.md dòng 557,559: chỉ tạo ScamReport hoạt động khi APPROVED; các cạnh quan hệ được admin xác nhận trong luồng duyệt. Dòng 1012–1013 status APPROVED, approved_at bắt buộc. Dòng 1040 shortestPath tối đa 3 bước tới ScamReport APPROVED.
- PA04_TEST_REPORT.md dòng 227 TC-28: kiểm duyệt, nạp node/cạnh không trùng, cảnh báo khu vực. API_CONTRACT.md dòng 136: CRITICAL override cả khi liên kết APPROVED trong 3 bước. SPRINT_GUIDE.md dòng 140 mô tả nạp qua submit và duyệt.
- Không sửa công thức hay thêm enum backend tùy ý. Backend là nguồn tính điểm, frontend hiển thị kết quả, data chuẩn bị bằng chứng. Nhãn historical sidecar không phải backend status.
- Luồng import exploratory trước đây đưa REPORTED report vào graph để test là **không phù hợp invariant operational PA03**. Không rerun importer cũ vào operational store. Cần thay QA importer sau khi hoàn tất role audit: giữ evidence staging riêng; graph risk chỉ có authorized APPROVED; không nối held identifiers vào đường dẫn rủi ro. Nếu Backend/FE muốn hiện lịch sử riêng, đưa proposal, không tự sửa.

## 4. Mốc thực tế trên máy Windows của user (bằng chứng log user cung cấp)
- Package PASS 164 file SHA, validator QA-1 PASS (text 1000; NER 500; VietQR 500; 105 PNG), addon PASS nhưng approved IOC 0, PA04 human gold NOT VERIFIED.
- Lỗi Windows cp1258 khi read_text xử lý UTF-8 và SQLite WinError32 khi cleanup đã được khắc phục; 7/7 test pipeline OK. RAM/commit memory gây Neo4j/OpenBLAS và Next webpack cache lỗi. Dùng venv riêng, Docker Desktop, giảm thread. Đã chạy lại thành công.
- Full dry-run 36.611 staging rows; không đồng nghĩa import. User đã chạy baseline và full `--apply-local --confirm-isolated-local --synthetic-smoke`, cả hai LOCAL_IMPORT_COMPLETED. Full API smoke 8/8 PASS, PostgreSQL/Neo4j awake, local backend 127.0.0.1:18000; Web localhost:3000. Sau reboot đã xác nhận Network history 200, entity POST 200, graph GET 200 (CORS OK).
- WEB01: lookup historical phone có Graph (4 node, 3 cạnh ở depth 3), tất cả is_violation false, nhưng verify score 100 SAFE, graph_penalty=0, graph_depth=0. Response có lời cảnh giác chưa có vi phạm. Hai API trả kết quả nhất quán với code chỉ tính approved graph, nhưng graph exploratory không được coi là operational PASS. Không tự đổi REPORTED thành APPROVED. Chưa chứng minh toàn bộ web/Android chạy đúng.
- Synthetic positive test CRITICAL đã PASS ở local trước đợt sửa, **không kích hoạt SOS**. Không thực hiện test SOS thực tế.
- Chưa chạy runtime local sau Batch08; offline tests không chứng minh full hệ thống đã hoạt động.

## 5. Tiến độ cumulative Batch08
Frozen input: 414 phone, 649 bank, 1743 URL = 2806 IOC rows; 250 cases/245 URL nguồn độc lập theo giá trị URL; 1263 nodes, 1013 edges. 122 file samples/datasets giữ nguyên.
- **175/250 vụ (70%); 773/1013 cạnh (76,31%)** đã kiểm nguồn và role mới; thêm 53 vụ/178 cạnh trong Batch08. 75 vụ/240 cạnh còn pending. Không phải số vụ newly collected.
- 152 REVIEW_CANDIDATE (78 phone edges, 53 bank edges, 21 domain edges); 417 HOLD_INVESTIGATION_ONLY; 106 HOLD_COLLATERAL_RISK; 51 HOLD_COLLECTIVE_EVIDENCE; 9 HOLD_SOURCE_AMBIGUITY; 38 HOLD_CHANGED_CONTROL. Tổng reviewed 773. Candidates là cạnh, không phải 152 unique approved identifiers.
- 704/2806 IOC rows liên kết review (482 bank, 177 phone, 45 URL); 431 pending direct source-role review; 1671 UPSTREAM_HISTORICAL_LABEL_ONLY. Không cộng IOC và graph vì overlap. Tất cả current_threat UNKNOWN, 0 production-approved, 0 eligible_for_scoring. 152 candidates còn cần authorized signoff, rights và current-control review; 19 candidate bank edges cần xem mapping.
- Batch06 CASE-REAL-0070–0081, 0083–0084 (không có 0082 trong input): tài khoản mượn, SIM bị giữ/hủy, tên chủ mâu thuẫn, đổi số, thông báo điều tra và typed identity phone/account.
- Batch07 CASE-REAL-0085–0118: rà 34 vụ, 102 cạnh, 33 URL nguồn (0088/0089 cùng bài nhưng hai vụ tách biệt). Thêm 33 candidates, 34 investigation holds, 16 collateral, 3 collective, 2 ambiguity, 14 changed-control. 0091/0094/0095/0099/0102/0111/0112/0114: SIM thu giữ/hủy/bỏ hoặc đổi chủ; 0096 SIM tháo khỏi carrier; 0092 đường dẫn cụ thể không được mở rộng thành cả host; 0101 có khác chữ số giữa đoạn mô tả và xử lý SIM; 0107/0113 tài khoản trung gian game; 0115 tài khoản cửa hàng vàng; 0114 có bằng chứng số được dùng bởi người khác trước đó (reassignment), không kết luận chủ hiện tại; 0117 phân biệt phone đăng ký ví nhận/đổi tiền với direct scam contact. Evidence từng cạnh: `reports/historical/manual_edge_reviews.json`, URL, line locators, paraphrase; date period không rõ -> null. Không mở website đích nghi độc hại.
- Batch08 CASE-REAL-0119–0140, 0142–0161, 0163–0173 (0141 không có trong frozen input, 0162 blocked), 53 vụ/178 cạnh. Thêm 48 candidates, 47 investigation holds, 65 collateral, 4 ambiguity, 14 changed control. Trọng điểm: 0123/0138/0144/0150/0167/0172 tài khoản mở bằng giấy tờ của người khác hoặc giả; 0126/0127 SIM đăng nhập/đăng ký ngân hàng khác direct contact, bị tịch thu/hủy; 0131 tên miền đã đổi; 0132/0144 chỉ xác minh URL path, hold host scope; 0145 SIM đăng ký bằng thông tin người không liên quan và tài khoản mượn; 0156 lệnh chuyển tiền bị hủy (không phải receiving account); 0158 phân biệt giao dịch hợp pháp trước và hành vi gian dối sau; 0169 số dùng chuyển tiền, không tự gán direct contact; 0170 và 0172 khác chữ số trong nguồn. 0150 gồm sáu tài khoản nhận trực tiếp, sáu tài khoản downstream, không suy diễn vai trò chủ tài khoản. 0124 và 0152 thông báo điều tra liệt kê nhiều cặp bank/account, giữ REPORTED. Evidence từng cạnh trong sidecar; không mở đích đáng ngờ.
- CASE-REAL-0162: original PDF luatvietnam không truy cập được qua công cụ tìm nguồn, 3 cạnh giữ PENDING_SOURCE_ROLE_REVIEW. Không điền bằng suy đoán; cần truy xuất PDF hợp lệ hoặc bản sao có provenance đối chiếu.
- CASE-REAL-0030 nguồn gốc portal Hải Phòng vẫn blocked (Batch05). VTC bổ trợ exact bank pairs lines 73–75: https://vtcnews.vn/chiem-doat-tai-san-bang-chieu-tro-ho-tro-lay-lai-tien-cho-nan-nhan-chuyen-nham-ar999335.html . Không coi original đã xác minh.
- Offline: historical 13/13 PASS; pipeline 7/7 PASS; 122 source groups trước Batch08 y nguyên; raw 122/122. Source SHA khớp tại Batch06. No production/DB write, no Git operations committing.

## 6. Các vấn đề toàn dataset chưa đóng (xem reports/FINAL_AUDIT_20261229.md)
- Bank runtime: 341/649 match seed catalog, 282 held do không có active bank, 26 held regex conflict. Tổng 308 held. Không đổi digits hoặc đoán BIN; Backend/QA làm rõ catalog.
- Graph schema projection cũ: 1237 nodes/991 edges compatible, 26 node/22 edge held; value-only graph identity khác SQL (bank_id, account_number); exact path URL không widen thành domain; held graph không được lan điểm.
- URL main 1743: 1671 upstream historical; addon 19.627 listed not approved, kiểm provenance/license/scope, freshness, dedup; 0 approved. 
- Addon: 2991 SMS source labels not gold, 120 QR synthetic, 2000 graph nodes/1356 edges synthetic, 11 case metadata review only. Main 1000 text, 13 coverage-only text, 500 NER, 500 VietQR, 105 PNG. Main/addon overlap 1671 URL, 448 text; không gộp metric/split bừa.
- NER F1 89,59%, dưới PA02/PA04 90%; text tactics exploratory exact 851/1000 không human gold/NFR2. VietQR 76/250 invalid bị false valid, aggregate 84,8%; 50 amount/purpose mismatches trên 35 URL hợp lệ; cần đối chiếu fixture/contract, không sửa label để pass. pHash thật BLOCKED do thiếu imagehash trong lần audit trước; fallback dHash khác pHash, 104/105 thành công; 1 ảnh >5MiB, normalized derivative đã có. 100 ảnh qa_real thiếu per-image manifest rights. Đây là trạng thái báo cáo trước, chưa retest trong Batch08.
- Thiếu source date không được tự điền, ngày upstream detected_at không là publication date. Bằng chứng lịch sử không được biến thành blacklists.

## 7. Cách tiếp tục theo thứ tự ưu tiên
1. Restore inputs; verify SHA/CRC của checkpoint; overlay đúng scope trong scratch. Đọc `manual_edge_reviews.json`, `historical_evidence_inventory.json`, `candidate_manifest.json`, `audit_historical_evidence.py`, `test_historical_evidence.py`. Rebuild inventory, xác nhận 175/773/152.
2. Batch09 bắt đầu CASE-REAL-0174 trở đi, nhưng đọc danh sách pending từ inventory chứ không assume mọi ID liên tục. Rà soát 75 vụ/240 cạnh còn pending (gồm 0030 và 0162). Theo từng source group; giữ source URL original, exact value+type+bank, role, evidence summary, line locators, historical date/period nếu có. Nếu không đọc được full source/role thì pending hoặc hold có lý do. Giữ frozen raw. Không tạo relation dựa chỉ vào co-occurrence.
3. Review 431 unmatched pending IOC, 1671 upstream và addon theo provenance và dedup. Đối chiếu text/NER/VietQR/image theo PA04, không hợp thức hóa syntax PASS thành semantic quality PASS.
4. Candidate manifest + reviewer authorized signoff, quyền dùng, current control/freshness, approval scope, expiry/revalidation/dispute. 152 candidates hiện chỉ là queue. Đừng tự phê duyệt. Real data đã approved mới có đường operational.
5. Chuẩn bị importer QA an toàn cho local fresh isolated volumes (không xóa volumes cũ tự động), staging tách khỏi operational graph, no auto-promote. Không chạm production. Đề xuất team Backend/FE luồng lịch sử và lời nhắc có nguồn, ngày, không xác nhận chủ hiện tại; giải quyết mapping/schema gap. Kiểm tra scoring đầy đủ theo PA03, không invent score historical. Backend AST offline default depth0=100 SAFE, depth1=15 CRITICAL, depth2=68 CRITICAL, depth3=80 CRITICAL, raw graph penalties 0/100/80/50; depth1–3 có trigger_sos true trong defaults. Điểm phụ thuộc runtime config và penalties khác, không coi ví dụ là mọi trường hợp.
6. Tạo synthetic control cho từng depth và negative (không approved), verify score, penalties, risk override, graph, contract UI, **không gửi SOS**. Real approved integration chỉ khi có phép và isolated DB. Kiểm tra PostgreSQL+Neo4j counts, Web01 request/response, QR URL Graph, Web/Android khác ghi rõ NOT_RUN nếu chưa test.
7. Final report + QA folder đầy đủ, regenerate SHA256SUMS.json và verify, check git diff, test regression. Đừng ghi đè file ngoài scope. User quyết định commit/push sau review; không git add .; loại trừ ZIP backup, `tools/`, file lạc `criptsqavalidate_dataset.py`, `.env`, secret. Không xóa tự động file ngoài phạm vi. Old git status của user đã có nhiều untracked ngoài QA. 

## 8. Lệnh kiểm tra offline sau restore (CMD Windows, tại root)
```bat
call "%USERPROFILE%\smartguard-qa-venv\Scripts\activate.bat"
set PYTHONUTF8=1
set OPENBLAS_NUM_THREADS=1
set OMP_NUM_THREADS=1
python scripts/qa/prepare_local_dataset.py
python scripts/qa/audit_historical_evidence.py
python scripts/qa/test_historical_evidence.py -v
python scripts/qa/test_qa_local_pipeline.py -v
python scripts/qa/import_local_qa.py --dataset full --dry-run
```
Không chạy --apply-local của importer hiện tại như vận hành chính thức. Checkpoint SHA riêng `CHECKPOINT_SHA256.json` không tự hash chính nó; full package SHA cũ không được regen ở giữa audit. Khi hoàn tất mới regenerate và xác nhận verify_package.
Local setup trước đây: Docker compose `-p smartguard_qa_local -f scripts/qa/local/compose.qa.yml` ports 15432/17687/17474; backend `python scripts/qa/local_env_guard.py --start-backend` port 18000, Web port 3000, riêng CMD; chỉ khởi động/nhập lại khi đã thống nhất isolation. Tham khảo LOCAL_RUN_GUIDE.md, không lấy production .env. 

## 9. Prompt copy sang chat mới
> Tiếp tục SmartGuard Data QA từ SmartGuard_Historical_Evidence_Audit_Batch08_20261229.zip và SMARTGUARD_HANDOFF_BATCH08_20261229.md. Đọc Project Sources và full QA replacement candidate trước, overlay patch Batch08, kiểm checksum. Tiến độ 175/250 vụ, 773/1013 cạnh, 152 review candidates (0 approved/score enabled). Tiếp tục Batch09 từ CASE-REAL-0174 và các case pending, sau đó toàn bộ IOC/addon và các lỗi còn mở. Chỉ sửa scripts/qa, không bịa nguồn/nhãn, không tự duyệt data, không sửa Backend/Frontend/Android, không production, không commit/push. Đối chiếu PA01–04, mục tiêu score/penalty/risk/graph nhất quán qua backend hiện hữu. Duy trì checkpoint có test, hash, report; xuất folder qa đầy đủ và local test guide sau khi được nghiệm thu. Không chạy lại từ đầu.
