# MÁY CHỦ ỨNG DỤNG BACKEND (FASTAPI)

Thành phần xử lý nghiệp vụ trung tâm cho Hệ thống **SmartGuard AntiScam**.

---

## 1. Yêu cầu môi trường
* Python 3.11+
* Docker & Docker Compose (khi chạy PostgreSQL 16 và Neo4j 5.18 qua container)

---

## 2. Hướng dẫn cài đặt và chạy máy chủ cục bộ

Chạy lệnh từ **thư mục gốc `antiscam-system`** để đảm bảo import chuẩn gói `backend.*`:

```bash
# 1. Cài đặt phụ thuộc
pip install -r backend/requirements.txt

# 2. Khởi chạy FastAPI (Hot-Reload)
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload

# 3. Chạy bộ kiểm thử tự động (chạy offline không cần Docker)
python -m pytest backend/tests/ -v
```

* **Swagger UI (OpenAPI):** [http://localhost:8000/docs](http://localhost:8000/docs)
* **Health Check:** [http://localhost:8000/health](http://localhost:8000/health)

### Chạy qua Docker Compose (PostgreSQL + Neo4j + Backend)
```bash
cp .env.example .env
docker compose up -d
```

---

## 3. Cấu trúc mã nguồn `backend/`

```text
backend/
├── app/
│   ├── api/v1/endpoints/
│   │   ├── auth.py          # Đăng ký, Đăng nhập JWT Bearer Token, /auth/me
│   │   ├── verification.py  # /verify/entity, /verify/vietqr, /verify/image-phash, /verify/post
│   │   ├── graph.py         # /graph/entity-tree (dựng node/edge cho Cytoscape.js)
│   │   ├── reports.py       # /reports/submit (upload ảnh biên lai), /reports
│   │   └── sos.py           # /sos/link-guardian, /sos/trigger, /alerts/nearby
│   ├── core/
│   │   ├── config.py        # Cấu hình đọc từ .env (DB, JWT, Gemini, Latency Budgets)
│   │   ├── database.py      # Kết nối PostgreSQL Async & Neo4j Driver (có fallback CI/offline)
│   │   └── security.py      # Băm mật khẩu PBKDF2-HMAC-SHA256 & tạo/giải mã JWT HS256
│   ├── models/              # Gói chứa ORM Models ánh xạ 17 bảng SQL
│   ├── schemas/             # Pydantic v2 Request/Response Data Contracts (auth, verification)
│   ├── services/
│   │   ├── graph_service.py         # Duyệt đồ thị đa bước k <= 3 (Neo4j + In-Memory fallback)
│   │   ├── nlp_service.py           # Nhận diện thao túng tâm lý (Regex + Gemini fallback)
│   │   ├── scoring_service.py       # Công thức tính điểm tín nhiệm 4 trọng số (0-100)
│   │   ├── verification_service.py  # Điều phối luồng Fast-Path (<100ms) và Deep-Path
│   │   └── vision_service.py        # Giải mã VietQR Napas TLV, tính & so khớp pHash 64-bit
│   └── main.py              # Khởi tạo FastAPI, CORS, Middleware đo X-Process-Time-Ms
├── init-db/
│   └── 01-init.sql          # DDL khởi tạo 17 bảng chuẩn 3NF trên PostgreSQL 16
└── tests/                   # Bộ kiểm thử Pytest chạy độc lập
```
