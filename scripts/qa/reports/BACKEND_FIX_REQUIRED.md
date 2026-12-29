# SmartGuard — Báo cáo bàn giao yêu cầu Backend/Web xử lý
**29/12/2026 | Checkpoint HIST-20261229-13-CLOSEOUT-LOCAL | Data QA only**

## 1. Phạm vi và kết quả thực tế
Bản đối chiếu: Project Source `antiscam-system-new.zip` SHA-256 `0f0f5319a614352238218e04986553deae0df04a96f318198cdf3bb5b8cd596d`; QA Full Local Candidate Batch13 Closeout. Revision git của máy người dùng cần ghi bằng `git rev-parse HEAD` trước bàn giao. Không chỉnh Backend, Web, Android, .env hoặc production.

Kết quả Windows do QA cung cấp:
- Package PASS 390/390; structural validation PASS; addon validation PASS; 51/51 kiểm thử QA regression PASS (16 historical, 7 upstream, 9 B12, 8 B13, 3 packaging, 8 pipeline).
- Dry-run và import PostgreSQL/Neo4j local cô lập thành công: 36.611 staging rows (bao gồm raw, normalized và addon, không phải 36.611 IOC duy nhất). Health PostgreSQL/Neo4j awake.
- Raw: 414 phone, 649 bank, 1.743 URL, 250 case, 1.263 nodes, 1.013 edges. Graph projection 1.237/991; held 26/22. Real operational graph 0/0; synthetic smoke 4 nodes/3 edges. Release-approved IOC = 0.
- API smoke full: 8/10 PASS, 2 FAIL (depth 2/3). Điểm số và raw graph/community penalties khớp cả 3 trường hợp; nhãn và cờ SOS lệch hợp đồng tại depth 2/3. UI local do QA quan sát cũng trả 15/nguy hiểm, 56/thận trọng, 68/thận trọng. Không xác nhận toàn bộ UAT PASS. Browser automation và Android chưa chạy cho bản này.
- 100 ảnh qa_real: người phụ trách QA xác nhận đã được quyền sử dụng và đã commit trước đây. Đối chiếu lại 100/100 SHA-256 giữa gói closeout và Project Source gốc khớp tuyệt đối. Không xem là ảnh mới cần commit/duyệt lại; giữ nguyên bytes. Quyền đăng tải các derivative hoặc dữ liệu khác không tự suy ra từ quyền sử dụng bộ ảnh gốc. Ghi nhận đính chính trạng thái rights HOLD của 100 ảnh trong báo cáo lịch sử; không sửa kết quả kiểm thử đã đóng băng, không suy ra phê duyệt blacklist.

## 2. BE-QA-001 — FAIL xác nhận trên API local: graph-depth override
**Ưu tiên P0 theo hợp đồng hiện tại, cần Backend xác nhận với nhóm.**
| Depth | Score expected = actual | Raw graph | Raw community | Risk expected | Risk actual | SOS expected / actual |
|---|---:|---:|---:|---|---|---|
| 1 | 15 | 100 | 60 | CRITICAL | CRITICAL | true / true |
| 2 | 56 | 80 | 60 | CRITICAL | CAUTION | true / false |
| 3 | 68 | 50 | 60 | CRITICAL | CAUTION | true / false |

Căn cứ tài liệu gốc:
- `docs/PA01_PROPOSAL.md` dòng 136; `docs/PA02_ANALYSIS.md` FR-3.5 dòng 197; `docs/PA04_TEST_REPORT.md` TC-23 dòng 389–393: ngưỡng thông thường 80/50/25. Theo riêng ngưỡng điểm, 56/68 là CAUTION; QA đồng ý nhận định này.
- PA02 FR-3.2 dòng 194: tìm đường tới nút vi phạm đã xác thực tối đa 3 bước.
- `docs/PA03_DESIGN.md` dòng 377, 513, 1108: override CRITICAL và cờ SOS khi nối tới báo cáo vi phạm trong graph_max_hops, bất kể điểm. PA04 TC-24 dòng 223; `docs/API_CONTRACT.md` dòng 136: CRITICAL dưới 25 **hoặc** có kết nối báo cáo APPROVED trong tối đa 3 bước.
- `backend/app/services/verification_service.py` dòng 41–55: verify_single_entity nhận depth từ graph_service (46) nhưng không truyền graph_depth vào calculate_score (50–55), chỉ trả graph_depth ở dòng 88. verify_post đã truyền graph_depth ở 166–173.
- `backend/app/services/scoring_service.py` dòng 19 mặc định graph_depth=0; dòng 58–62 có override. Đây là nguyên nhân kỹ thuật phù hợp với kết quả API.

Đề xuất: Backend truyền `graph_depth=depth` vào calculate_score ở fast path, giữ công thức 100 - tổng điểm phạt có trọng số, giữ ngưỡng và score 15/56/68. Depth1 bị cap 15 theo quy tắc đang có; depth2 = 100-0.4*80-0.2*60=56, depth3 = 100-0.4*50-0.2*60=68. Không ép score 56/68 xuống dưới 25 để khớp nhãn. Nếu nhóm muốn phân loại **chỉ** theo điểm thì phải thống nhất sửa PA03, PA04 TC-24, API contract, test và UX; đó là thay yêu cầu, không phải sửa Data QA.
Nghiệm thu: API và Web vẫn hiện score 15/56/68, raw penalties và nhãn theo chính sách đã duyệt; regression depth 0,1,2,3,4, PENDING, các biên 80/50/25; UI giải thích override rõ ràng, thống nhất Web/Android. Chỉ kiểm tra cờ, không gửi SOS thật.

## 3. BE-QA-002 — BLOCKED tích hợp dữ liệu lịch sử, không phải lỗi format
Case QA PHONE-0026 (không nêu lại định danh thật): dữ liệu trong phone_samples.json có bằng chứng nguồn lịch sử, status REPORTED, current_status UNKNOWN, production_approved=false. Khi kiểm tra Web: không ghi nhận vi phạm. Đây là hành vi phù hợp với cơ chế Batch13 staging-only, không đủ căn cứ kết luận lỗi Backend. Tương tự cho STK/URL lịch sử.
- PA02 FR-5.2 dòng 203 yêu cầu kiểm duyệt bằng chứng trước cập nhật Graph. PA03 dòng 557/559, 1012–1013 quy định dòng phê duyệt APPROVED; dòng 1040 truy vấn shortestPath. Batch13 giữ 194 candidate edge reviews chưa ký, 0 real operational graph và không ghi blacklist công khai.
- Backend cần thiết kế/hoàn thiện đường đọc dữ liệu lịch sử thực sự đã được phép, tách báo cáo lịch sử/nguồn/Ngày báo cáo/độ mới/current_status khỏi vi phạm đã phê duyệt; không đồng nhất REPORTED với verified/current scam. Có thể có thay đổi người sở hữu hoặc trạng thái theo thời gian. Điểm/risk phải có căn cứ chính sách, không tự gán trừ điểm chỉ vì có mặt trong file QA.
- Đề nghị nhóm thống nhất workflow kiểm duyệt, dữ liệu được phép đưa vào vận hành, chính sách freshness và thu hồi đính chính; Web phân biệt không có bản ghi vi phạm với an toàn tuyệt đối. Không chuyển tất cả dữ liệu staging thành APPROVED hoặc nhập vào production để làm test PASS.
- Nghiệm thu synthetic APPROVED/PENDING/UNKNOWN và các case lịch sử theo phạm vi phê duyệt, có source/timestamp, score, graph, risk và lý do; giữ real data không auto-blacklist.

## 4. BE-QA-003 — typed identity (offline reproduced, live DB retest pending)
`backend/app/services/graph_service.py`: shortestPath tìm nhiều label theo value/account_number/phone, cache value-only; `backend/app/api/v1/endpoints/verification.py` dòng 56–84: bank_code không được truyền qua fast path. Synthetic collision cùng chuỗi số khác loại phone/bank hoặc ngân hàng khác đã ra 15/CRITICAL trong offline adapter. Chưa xác nhận bằng Cypher thực trên DB local.
Đề xuất phân biệt entity_type, canonical value, bank_code/BIN; typed cache/index và graph query đồng bộ với PostgreSQL, không gộp số giống nhau. API entity_type domain/social không được mặc định phone_number; hoặc từ chối input không hỗ trợ rõ ràng. Kiểm tra formatting bank account theo hợp đồng, không pad/truncate. Nghiệm thu bằng synthetic collision, inactive/pending nodes, cache và graph API.

## 5. BE-QA-004 — Bank catalog (FR-5.4, PA02 dòng 205; API_CONTRACT dòng 189)
649/649 có BIN candidate trong projection; 341 match regex seed, 282 thiếu ngân hàng active trong seed 5 banks, 26 regex conflict (19 có tài liệu hỗ trợ xem xét, 7 chưa đủ). Tổng 308 mapping runtime HOLD. Đề xuất Backend/Admin cập nhật catalog đã xác nhận và regex theo loại tài khoản/nguồn; không nới toàn bộ regex, không biến candidate BIN thành xác nhận tài khoản thật. Retest đủ 649 và ghi lại mapping, không auto-approve.

## 6. BE-QA-005 — NER, VietQR, ảnh
- NER: offline 500 controlled fixtures, 381 exact, micro-F1 89,59% (TP598/FP38/FN101), phone F1 64,41%, 119 mismatch rows. PA02 NFR-2 dòng 240 mục tiêu >=90%; đây không phải human gold, chưa kết luận nghiệm thu NFR-2. Đề xuất sửa normalization/context/boundaries/negative examples trong NLPService; retest frozen set + gold độc lập, không đổi nhãn để ép PASS.
- VietQR: 500 offline ASGI với DB stub, 424 expected HTTP (84,8%); 250 valid đúng, 174 invalid đúng 400, 66 invalid trả 200, 10 invalid trả 500 do nonfinite amount. PA04 TC-13. IDs VQR-400,401,407,408,414,415,421,422,428,429. Validate TLV/CRC/host/finite amount, trả 400 cho payload invalid; xác nhận riêng contract URL amount/addInfo/accountName. 120 synthetic QR decoder outcomes PASS; 122 multipart offline PASS. Live smoke chỉ kiểm một QR hợp lệ, chưa retest toàn bộ 500.
- 105 ảnh PNG signature PASS; true pHash 104 hashable, 1 oversize expected reject; 105 multipart outcomes offline PASS. PA04 TC-17, PA02 NFR-2 Hamming <=10. Không có bằng chứng lỗi runtime pHash cần sửa ở test này; kiểm tra downstream scoring và quyền sử dụng từng dữ liệu bổ sung khi cần. Giữ 100 ảnh cũ như mục 1.

## 7. Data scope, commit và retest
Bản QA local vẫn chưa phải production/UAT release. 19.627 URL archive, 2.991 SMS archive, 120 QR synthetic, 2.000 nodes/1.356 edges synthetic, 11 metadata review only. SMS 1.095 UNKNOWN, 181 privacy flags cần review; rights/provenance, nguồn và trạng thái phê duyệt của dữ liệu mới vẫn độc lập. PhishVN/SMS archive khai báo CC BY 4.0, cần giữ attribution và không suy ra nhãn gold hay quyền phát hành mọi định danh cá nhân. Chi tiết báo cáo Batch12/13 có trong scripts/qa/reports/historical; kiểm tra nội dung nhạy cảm trước khi stage. Gói private đủ chạy local, nhưng commit scoped có thể cần gói dữ liệu riêng để tái lập.
- Chỉ stage file đã review trong scripts/qa. Không stage file ZIP ngoài repo, file tạm, tools/, env/token, SQLite, dữ liệu thật chưa được phép. Không đổi 100 ảnh cũ, không cần stage lại nếu không có diff.
- Báo cáo này không chứa số điện thoại, STK, URL nghi ngờ hoặc ID cá nhân thật; có thể bàn giao cùng QA code sau khi kiểm tra staged diff. Không sửa manifest hiện hành để che file bị loại khỏi commit.
- Sau Backend patch: ghi commit hash, dùng Docker isolated QA, import fresh synthetic, chạy smoke full, xác nhận API score/label/penalties/graph, retest UI, NER/QR/pHash và bank mapping. Không gửi SOS, không import production. Báo PASS/FAIL/BLOCKED/NOT_RUN từng test, không ghi đè evidence trước fix.
- Checkpoint: đã hoàn thành local import và smoke trên Windows; còn BE-QA-001 FAIL xác nhận, BE-QA-002 BLOCKED chính sách/phê duyệt, BE-QA-003 offline cần live DB, BE-QA-004 mapping HOLD, BE-QA-005 NER/QR offline gaps. Chờ Backend sửa và QA retest. Chưa thực hiện commit/push trên máy Windows trong phiên này.
