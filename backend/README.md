# Backend API (FastAPI)

Thành phần máy chủ nghiệp vụ trung tâm (Module A & Module B) của hệ thống **SmartGuard**.

---

## 1. Yêu cầu môi trường
- Python 3.11+
- Docker & Docker Compose *(tùy chọn khi chạy PostgreSQL 16 và Neo4j 5.18 cục bộ; mặc định hỗ trợ kết nối Supabase + Neo4j AuraDB hoặc fallback in-memory cho CI)*

---

## 2. Hướng dẫn cài đặt và chạy máy chủ cục bộ

Chạy lệnh từ **thư mục gốc `antiscam-system`** để đảm bảo import chuẩn gói `backend.*`:

```bash
# 1. Cài đặt phụ thuộc
pip install -r backend/requirements.txt

# 2. (Tùy chọn) Khởi tạo 19 bảng PostgreSQL & nạp 1.150 nút đồ thị Neo4j
python scripts/init_supabase.py
python scripts/seed_data.py

# 3. Khởi chạy FastAPI (Hot-Reload)
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload

# 4. Chạy bộ kiểm thử tự động (50 ca kiểm thử độc lập)
python -m pytest backend/tests/ -v
```

- **Swagger UI (OpenAPI):** `http://localhost:8000/docs`
- **Health / Keepalive:** `http://localhost:8000/health` và `http://localhost:8000/keepalive`

### Chạy qua Docker Compose (PostgreSQL + Neo4j + Backend)
```bash
cp .env.example .env
docker compose up -d --build
```

---

## 3. Cấu trúc mã nguồn `backend/`

```text
backend/
├── app/
│   ├── api/v1/endpoints/
│   │   ├── admin.py         # Kiểm duyệt báo cáo, Outbox retry, giải quyết khiếu nại, ngân hàng, cấu hình, khóa user
│   │   ├── auth.py          # Đăng ký, đăng nhập JWT Bearer Token, /auth/me, kiểm tra khóa tài khoản
│   │   ├── disputes.py      # /disputes/submit (băm SHA-256 CCCD, hạn 48h làm việc), /disputes
│   │   ├── graph.py         # /graph/entity-tree (dựng node/edge cho Cytoscape.js)
│   │   ├── reports.py       # /reports/submit (upload ảnh biên lai lên Supabase Storage), /reports
│   │   ├── sos.py           # /sos/link-guardian, /sos/confirm-guardian, /sos/register-device, /sos/trigger, /alerts/nearby
│   │   └── verification.py  # /verify/entity, /verify/vietqr, /verify/qr-image, /verify/url, /verify/image-phash, /verify/post, /verify/history
│   ├── core/
│   │   ├── config.py        # Cấu hình đọc từ .env (Supabase, Neo4j, JWT, Gemini rotation, Safe Browsing)
│   │   ├── database.py      # Kết nối PostgreSQL Async & Neo4j Driver (có fallback CI/offline)
│   │   ├── pg_store.py      # Lớp lưu trữ bền vững trực tiếp xuống PostgreSQL/Supabase
│   │   └── security.py      # Băm mật khẩu PBKDF2-HMAC-SHA256 & tạo/giải mã JWT HS256
│   ├── models/
│   │   └── entities.py      # 19 lớp thực thể ánh xạ lược đồ PostgreSQL 3NF
│   ├── schemas/             # Pydantic v2 Request/Response Data Contracts (auth, verification)
│   ├── services/
│   │   ├── fcm_service.py           # Adapter đẩy thông báo SOS qua Firebase Cloud Messaging HTTP v1
│   │   ├── graph_service.py         # Duyệt đồ thị đa bước k <= 3 (Neo4j + In-Memory fallback)
│   │   ├── nlp_service.py           # Nhận diện đòn tâm lý, NER tiếng Việt & Gemini Flash-Lite What-If
│   │   ├── repositories.py          # ConfigRepository, LookupRepository, BankRepository, AuditRepository, OutboxSyncService
│   │   ├── scoring_service.py       # Công thức tính điểm tín nhiệm 3 bước (trọng số, sàn đòn tâm lý, ghi đè 3 bước)
│   │   ├── storage_service.py       # Adapter tải ảnh chứng từ lên Supabase Storage bucket `evidence`
│   │   ├── url_service.py           # Chuẩn hóa URL & kiểm tra Google Safe Browsing API v4 (kèm fallback cục bộ)
│   │   ├── verification_service.py  # Điều phối luồng Fast-Path và Deep-Path
│   │   └── vision_service.py        # Giải mã VietQR Napas TLV, tính & so khớp pHash 64-bit
│   └── main.py              # Khởi tạo FastAPI, CORS, Middleware đo X-Process-Time-Ms, /health, /keepalive
├── init-db/
│   └── 01-init.sql          # DDL khởi tạo 19 bảng chuẩn 3NF trên PostgreSQL 16
└── tests/                   # Bộ kiểm thử Pytest chạy độc lập (50 ca kiểm thử)
```
