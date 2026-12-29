# SmartGuard — Full QA local candidate Batch13 Closeout (29/12/2026)
**Local QA only. Not a production release; no real violation approved.** Gói có duy nhất thư mục qa/. Chỉ thay scripts/qa, không overlay Backend/Web/Android/.env, không thay đổi raw. Tài liệu này thay thế hướng dẫn vận hành cũ; báo cáo lịch sử được giữ làm bằng chứng, không dùng lệnh cũ.
## 1. Windows CMD: backup và thay folder
Tắt Uvicorn/Next.js (Ctrl+C tại từng cửa sổ). Tại ROOT repo:
```bat
git branch --show-current
git status --short
```
Kiểm tra nhánh QA của bạn (trước đây qa-data-collector), không overwrite thay đổi chưa review. Backup toàn bộ scripts/qa ra ngoài repo bằng Explorer. Giải nén ZIP vào thư mục tạm; chép folder qa mới vào scripts/qa (không tạo scripts/qa/qa). Không xóa backup, không chép thêm code ngoài scripts/qa.
## 2. Kiểm tra trước import (root CMD)
Dùng venv QA đã cài ở máy bạn; nếu chưa có, làm venv riêng và cài dependencies từ backend/requirements.txt, không chỉnh file requirements gốc. Batch12 quality cần ImageHash/OpenCV trong requirements.batch12.txt; cài vào venv riêng phù hợp phiên bản Python (Python 3.12 đã thử offline, pin OpenCV có thể không có wheel cho Python 3.14, không ép cài global).
```bat
call "%USERPROFILE%\smartguard-qa-venv\Scripts\activate.bat"
set PYTHONUTF8=1
set OPENBLAS_NUM_THREADS=1
set OMP_NUM_THREADS=1
python scripts/qa/verify_package.py
python scripts/qa/validate_dataset.py
python scripts/qa/validate_vn_three_tier.py
python scripts/qa/prepare_local_dataset.py
python scripts/qa/test_historical_evidence.py -v
python scripts/qa/test_qa_local_pipeline.py -v
python scripts/qa/test_upstream_corpora.py -v
python scripts/qa/test_batch12_quality.py -v
python scripts/qa/test_batch13_quality.py -v
python scripts/qa/test_batch13_packaging.py -v
python scripts/qa/import_local_qa.py --dataset full --dry-run
```
Checksum verify trước mọi lệnh sinh lại dữ liệu/log. 51 unit/evidence tests theo bản Backend gốc; nếu Backend code đã sửa, tests pinned baseline evidence cần retest và review revision mới, không thay labels để ép PASS. Dry-run 36,611 staging rows; 414 phone,649 bank,1743 URL,250 cases,1263 nodes,1013 edges; 1237/991 là projection tương thích cấu trúc, **không phải Graph được import**. Real data staging-only: 0 real operational nodes/edges and no public blacklist rows.
## 3. Fresh isolated Docker (không dùng compose gốc)
Khởi động Docker Desktop. Kiểm tra container và volume:
```bat
docker ps
docker volume ls
```
Dùng project QA cố định smartguard_qa_local. Giữ volume cũ. Nếu có volume batch13closeout từ lần chạy trước hoặc container đang dùng database khác, dừng và kiểm tra; không xóa/ghi đè. Chỉ dừng container của QA project, không dùng down -v. Fresh volume override:
```bat
docker compose -p smartguard_qa_local -f scripts/qa/local/compose.qa.yml down
docker compose -p smartguard_qa_local -f scripts/qa/local/compose.qa.yml -f scripts/qa/local/compose.qa.batch13closeout.yml up -d
docker compose -p smartguard_qa_local -f scripts/qa/local/compose.qa.yml -f scripts/qa/local/compose.qa.batch13closeout.yml ps
```
Xác nhận port loopback 15432,17687,17474, PG healthy và mount đúng tên smartguard_qa_local_batch13closeout_pg/neo. Nếu không đúng, dừng trước init/import. Neo4j có thể cần chờ.
```bat
python scripts/qa/local_env_guard.py --initialize
python scripts/qa/import_local_qa.py --dataset full --apply-local --confirm-isolated-local --synthetic-smoke
```
Kỳ vọng LOCAL_IMPORT_COMPLETED, staging 36,611; 0 real Graph nodes/edges, 4 synthetic nodes/3 edges only. Public phone/bank/domain/scam_reports trống trước import. Không phê duyệt real data, không xóa database nếu guard từ chối. Không import baseline sau full. Không dùng env Production. Local guard cố định thread limits=1, ports và credentials chỉ cho QA local.
## 4. CMD 1: chạy Backend
```bat
python scripts/qa/local_env_guard.py --start-backend
```
Giữ terminal mở. Server 127.0.0.1:18000. Ghi lại actual readiness, không kết luận chỉ theo health.
## 5. CMD 2: smoke test
Mở CMD mới tại ROOT, activate venv và set các biến ở mục 2.
```bat
python scripts/qa/smoke_local_api.py --dataset full --expect-synthetic-smoke
python scripts/qa/smoke_local_api.py --dataset full --show-synthetic-values
```
Smoke score kiểm tra cả 3 depth, in expected và actual, exit code 1 nếu lệch. Contract với default seed hiện tại: 15,56,68; raw graph penalties 100,80,50; community 60; CRITICAL cả ba. Backend gốc có lỗi depth2/3 CAUTION đã tái hiện offline. Đừng ép test PASS; gửi actual JSON đã ẩn thông tin nhạy cảm cho Backend. Không gọi SOS; cờ trigger_sos chỉ là kết quả test.
## 6. CMD 3: chạy Web với API local
Tại ROOT:
```bat
cd web
set NEXT_PUBLIC_API_URL=http://127.0.0.1:18000/api/v1
npm run dev
```
Nếu chưa cài dependencies, npm ci trước npm run dev. Mở cửa sổ ẩn danh localhost:3000/verify. Kiểm tra DevTools Network: tất cả API verify phải tới 127.0.0.1:18000. Nếu xuất hiện production onrender/Vercel/Supabase thì dừng ngay. Không dùng token/session thật.
Dùng các fixture synthetic từ --show-synthetic-values: STK theo depth, VietQR TLV, dummy .invalid. So sánh score, risk_level, graph_depth, graph_penalty, community_penalty, trigger_sos và Graph. Không click SOS, report/approve/dispute, không truy cập URL nghi ngờ. Chỉ upload synthetic ảnh QR đã có trong normalized/ai3_batch12/images/qr; 100 qa_real HOLD.
## 7. Dừng và bàn giao
Ctrl+C Web và Backend. Tại ROOT:
```bat
docker compose -p smartguard_qa_local -f scripts/qa/local/compose.qa.yml -f scripts/qa/local/compose.qa.batch13closeout.yml down
git status --short
git diff --stat -- scripts/qa
git diff --name-only
```
Không dùng down -v, git add ., commit/push tự động. Tham khảo QA_RELEASE_STATUS.md và BACKEND_HANDOFF_BATCH12/13.md. Không đưa raw, normalized PII, lịch sử IOC, ảnh chưa rõ quyền, log, .env, DB files lên GitHub khi chưa được phép. Chỉ stage lựa chọn đã review; nếu Backend/Web/Android xuất hiện trong diff, phân biệt thay đổi của nhóm và của bạn, không tự revert. 
## 8. Trạng thái thực tế
Offline regression và SQLite PASS, không Docker/API/browser thực tế trong executor. API route/mapper offline đã kiểm định, không thay thế end-to-end. Data QA đủ để bàn giao local candidate, chưa đủ điều kiện production hay chốt PA04/UAT PASS.
