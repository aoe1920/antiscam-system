# SmartGuard – QA-1 Test Tools

Thư mục này chứa các công cụ kiểm tra bộ dữ liệu QA-1 và gọi các endpoint kiểm thử trên Render. Dataset được lưu tại `scripts/demo_samples/`. Chạy lệnh từ thư mục gốc repository.

## 1. Kiểm tra cấu trúc dataset (offline)

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\validate_qa1_dataset.py
```

## 2. Đánh giá NER bằng source local

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\evaluate_ner_local.py
```

Lệnh này cần môi trường Python có các dependencies của Backend. Đây là phép đo source local, không phải kết quả Render.

## 3. Chạy toàn bộ suite trên Render

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\run_qa1_all_render.py
```

Script tự yêu cầu nhập `CHAY QA1` trước khi gửi request. Batch dự kiến gồm 64 HTTP requests: 1 health check, 48 `/verify/post`, 10 `/verify/vietqr`, 1 `/verify/qr-image` và 4 `/verify/image-phash`. Script không gọi `/reports/submit`, không duyệt report và không ghi trực tiếp Neo4j.

**Tác động cần biết:** `/verify/post` có thể ghi lịch sử `lookup_history`; tùy cấu hình backend, nội dung text/URL có thể được chuyển tới Gemini hoặc Google Safe Browsing. Chỉ chạy khi đã chấp nhận các tác động này.

## 4. Chạy riêng từng suite

Hai runner riêng cũng yêu cầu cờ xác nhận rõ ràng:

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\run_qa1_full_tests.py --confirm-render-side-effects --allow-external-service-calls
.\.venv\Scripts\python.exe .\scripts\qa1\run_qa1_ner_render.py --confirm-render-side-effects --allow-external-service-calls
```

## 5. Kết quả chạy

Các file JSON/CSV/TXT phát sinh được lưu trong `scripts/qa1/results/`. Thư mục này được Git bỏ qua để tránh commit log từng lần chạy.

## 6. Giới hạn kết quả hiện tại

Kết quả trong `scripts/demo_samples/nfr2_accuracy_report.md` là baseline ngày 18/12/2026. NER và VietQR chưa đạt ngưỡng mong đợi 90%; pHash chưa có reference set để tính matching accuracy; luồng report thật và graph Neo4j chưa được xác minh. Không diễn giải baseline này thành kết quả nghiệm thu PASS.
