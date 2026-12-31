# Backend API — FastAPI

Thành phần máy chủ nghiệp vụ trung tâm thuộc Module A và Module B của hệ thống **SmartGuard**.

---

## 1. Yêu cầu môi trường

- Python 3.11+
- Kết nối Supabase PostgreSQL 16 và Neo4j AuraDB, hoặc chạy cục bộ qua Docker Compose; tự động chuyển sang chế độ bộ nhớ độc lập khi chạy kiểm thử tự động trên CI.

---

## 2. Cài đặt và vận hành cục bộ

Thực thi từ thư mục gốc `antiscam-system`:

```bash
pip install -r backend/requirements.txt
python scripts/init_postgres.py
python scripts/init_neo4j.py
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
python -m pytest backend/tests/ -v
```

- **Swagger UI:** `http://localhost:8000/docs`
- **Chỉ mục API v1:** `http://localhost:8000/api/v1`
- **Giám sát trạng thái:** `http://localhost:8000/health` và `http://localhost:8000/keepalive`

---

## 3. Cấu trúc mã nguồn

```text
backend/
├── app/
│   ├── api/v1/endpoints/
│   │   ├── admin.py                — Duyệt báo cáo, Outbox retry, khiếu nại, ngân hàng, trọng số, khóa tài khoản, đồng bộ đe dọa, chỉ số hạ tầng
│   │   ├── auth.py                 — Đăng ký, đăng nhập PBKDF2-HMAC-SHA256, cấp JWT HS256 và truy vấn phiên hiện tại
│   │   ├── disputes.py             — Tiếp nhận khiếu nại chính chủ, băm SHA-256 CCCD, tự động xác minh và ẩn thông tin nhạy cảm
│   │   ├── graph.py                — Truy vấn cây đồ thị liên kết thực thể định dạng Cytoscape.js
│   │   ├── reports.py              — Tiếp nhận tố cáo kèm ảnh bằng chứng, chấm điểm uy tín và tự động gắn cờ spam
│   │   ├── sos.py                  — Liên kết bảo hộ hai chiều, xác thực danh tính thiết bị FCM, phát SOS và cảnh báo bán kính 3 km
│   │   └── verification.py         — Thẩm định thực thể nhanh, bài đăng, VietQR, ảnh QR, URL, pHash, biên lai, âm thanh và hàng đợi bất đồng bộ
│   ├── core/
│   │   ├── config.py               — Quản lý cấu hình môi trường, dẫn xuất khóa bí mật an toàn ở production và xoay vòng khóa Gemini
│   │   ├── database.py             — Kết nối Neo4j Driver đơn bản và phiên SQLAlchemy bất đồng bộ
│   │   ├── pg_store.py             — Lớp lưu trữ bền vững trên 19 bảng PostgreSQL kết hợp hồ kết nối và bộ đệm
│   │   ├── runtime_infra.py        — Bộ đệm tra cứu nóng LRU+TTL/Redis, hồ kết nối PgConnectionPool, hàng đợi tác vụ và giới hạn tần suất IP
│   │   └── security.py             — Mã hóa mật khẩu PBKDF2 100.000 vòng và xác thực nghiêm ngặt tiêu đề thuật toán JWT HS256
│   ├── models/
│   │   └── entities.py             — 19 thực thể ánh xạ lược đồ cơ sở dữ liệu chuẩn 3NF
│   ├── schemas/                    — Hợp đồng dữ liệu đầu vào và đầu ra Pydantic v2
│   ├── services/
│   │   ├── audio_service.py        — Phân tích tệp ghi âm, tin nhắn thoại và lời thoại cuộc gọi thời gian thực
│   │   ├── fcm_service.py          — Chuyển phát đẩy khẩn cấp dữ liệu ưu tiên cao qua Firebase Cloud Messaging HTTP v1
│   │   ├── graph_service.py        — Duyệt đường đi ngắn nhất tối đa 3 bước trên Neo4j
│   │   ├── ml_classifier_service.py — Mô hình phân loại lừa đảo tiếng Việt TF-IDF N-gram kết hợp Multinomial NB gọn nhẹ
│   │   ├── nlp_service.py          — Nhận diện 4 nhóm đòn tâm lý, trích xuất thực thể tiếng Việt và sinh kịch bản What-If
│   │   ├── repositories.py         — Kho cấu hình, lịch sử tra cứu, ngân hàng Napas, nhật ký kiểm toán và đồng bộ Outbox
│   │   ├── reputation_service.py   — Hệ thống điểm uy tín người báo cáo, chống đánh phá dữ liệu và tự động kiểm chứng khiếu nại
│   │   ├── scoring_service.py      — Công thức chấm điểm tín nhiệm 3 bước
│   │   ├── storage_service.py      — Tải ảnh bằng chứng lên Supabase Storage bucket evidence
│   │   ├── threat_feed_service.py  — Thu thập, khử trùng lặp và đồng bộ tự động tên miền độc hại vào Supabase và Neo4j
│   │   ├── url_service.py          — Chuẩn hóa URL, phát hiện IDN homograph, Damerau-Levenshtein typosquatting và Google Safe Browsing
│   │   ├── verification_service.py — Điều phối luồng kiểm chứng Fast-Path và Deep-Path
│   │   └── vision_service.py       — Giải mã VietQR EMVCo kèm CRC-16, tính pHash 64-bit và kiểm định biên lai chuyển khoản bằng ELA
│   └── main.py                     — Khởi tạo FastAPI, CORS, tiêu đề bảo mật OWASP, RateLimitGuard và đo X-Process-Time-Ms
├── init-db/01-init.sql             — Lược đồ DDL 19 bảng PostgreSQL 16
├── init-db/04-disputes-admin.sql   — Cột lưu kết quả đối chiếu biên lai và chỉ mục cho khiếu nại, người dùng, nhật ký
└── tests/                          — 98 ca kiểm thử đơn vị và tích hợp chạy độc lập
```
