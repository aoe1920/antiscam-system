# ĐẶC TẢ GIAO DIỆN LẬP TRÌNH ỨNG DỤNG (API CONTRACT)

Tài liệu này xác lập hợp đồng dữ liệu giữa **Backend (Module A & B)** với **Web Frontend (Module C)** và **Android App (Module D)**. Tất cả các bên tuân thủ nghiêm ngặt định dạng dữ liệu bên dưới để triển khai độc lập mà không bị phụ thuộc tiến độ.

* **Base URL Production (Render Singapore):** `https://smartguard-hcmus-api.onrender.com/api/v1`
* **Base URL cục bộ:** `http://localhost:8000/api/v1`
* **Content-Type:** `application/json` (trừ các endpoint tải tệp dùng `multipart/form-data`)
* **Xác thực:** Bearer Token trong header `Authorization: Bearer <access_token>`

---

## 1. Chuẩn hóa phản hồi chung

### Phản hồi thành công (HTTP 200, 201)
```json
{
  "success": true,
  "data": { ... },
  "message": "Mô tả kết quả thực thi"
}
```

### Phản hồi thất bại (HTTP 400, 401, 403, 404, 500)
```json
{
  "detail": {
    "code": "MA_LOI_HE_THONG",
    "message": "Nội dung thông báo lỗi chi tiết"
  }
}
```

---

## 2. Danh mục các Endpoint cốt lõi

### 2.1. Phân hệ Xác thực (Module A)

#### `POST /auth/register`
* **Mô tả:** Đăng ký tài khoản người dùng hoặc người bảo hộ.
* **Request:**
```json
{
  "full_name": "Nguyễn Văn A",
  "phone": "0912345678",
  "email": "vana@example.com",
  "password": "Password123@",
  "role": "user" // "user" hoặc "guardian"
}
```
* **Response (HTTP 201):**
```json
{
  "success": true,
  "data": {
    "user_id": "uuid-v4-string",
    "phone": "0912345678",
    "role": "user",
    "created_at": "2026-11-06T08:00:00Z"
  },
  "message": "Đăng ký tài khoản thành công"
}
```

#### `POST /auth/login`
* **Mô tả:** Đăng nhập lấy JWT Bearer Token.
* **Request:**
```json
{
  "phone": "0912345678",
  "password": "Password123@"
}
```
* **Response (HTTP 200):**
```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "token_type": "bearer",
    "expires_in": 86400,
    "user": {
      "user_id": "uuid-v4-string",
      "full_name": "Nguyễn Văn A",
      "phone": "0912345678",
      "role": "user"
    }
  }
}
```

---

### 2.2. Phân hệ Kiểm chứng & Tính điểm tín nhiệm (Module A, B, D)

#### `POST /verify/entity`
* **Mô tả:** Kiểm tra độ an toàn của số điện thoại, tài khoản ngân hàng hoặc chuỗi văn bản trao đổi nghi vấn.
* **Request:**
```json
{
  "entity_type": "bank_account", // "bank_account", "phone_number", "content_text"
  "value": "1029384756",
  "bank_code": "970415", // Mã định danh ngân hàng (Vietinbank) nếu type = bank_account
  "content_text": "Em cọc giữ phòng trước 1 triệu nhé không người khác lấy mất" // Tùy chọn để phân tích NLP
}
```
* **Response (HTTP 200):**
```json
{
  "success": true,
  "data": {
    "entity_value": "1029384756",
    "entity_type": "bank_account",
    "credit_score": 18.5,
    "risk_level": "CRITICAL", // "SAFE" (80-100), "CAUTION" (50-79), "HIGH_RISK" (25-49), "CRITICAL" (<25)
    "penalties": {
      "graph_penalty": 40.0,      // S_g (0-100), trọng số W_g = 0.40
      "psychology_penalty": 25.0, // S_p (0-100), trọng số W_p = 0.25
      "community_penalty": 16.5,  // S_s (0-100), trọng số W_s = 0.20
      "image_penalty": 0.0        // S_i (0-100), trọng số W_i = 0.15
    },
    "graph_summary": {
      "has_violation_in_path": true,
      "shortest_path_hops": 1,
      "connected_reports_count": 8
    },
    "what_if_scenarios": [
      "Bước 1: Đối tượng thúc ép chuyển khoản cọc gấp với lý do có nhiều người đang hỏi thuê.",
      "Bước 2: Sau khi nhận tiền, đối tượng viện lý do chưa nhận được hoặc yêu cầu thêm phụ phí hợp đồng.",
      "Bước 3: Chặn toàn bộ liên lạc qua điện thoại và mạng xã hội, xóa tin nhắn hội thoại."
    ]
  }
}
```

#### `POST /verify/vietqr`
* **Mô tả:** Bóc tách chuỗi mã VietQR từ camera Android hoặc ảnh chụp.
* **Request:**
```json
{
  "qr_payload": "00020101021238580010A00000072701280006970415011410293847560208QRIBFTTA5303704540710000005802VN62110807DAT COC6304ABCD"
}
```
* **Response (HTTP 200):**
```json
{
  "success": true,
  "data": {
    "bank_bin": "970415",
    "bank_name": "VietinBank",
    "account_number": "1029384756",
    "amount": 1000000,
    "transfer_content": "DAT COC",
    "credit_score": 18.5,
    "risk_level": "CRITICAL"
  }
}
```

#### `POST /verify/image-phash`
* **Mô tả:** Tải ảnh phòng trọ/tuyển dụng lên để so khớp với kho ảnh lừa đảo đã ghi nhận.
* **Request:** `multipart/form-data`
  * `image`: Tệp ảnh dạng JPEG/PNG.
* **Response (HTTP 200):**
```json
{
  "success": true,
  "data": {
    "calculated_phash": "a3b2c1d4e5f60718",
    "is_duplicate_scam_image": true,
    "min_hamming_distance": 2, // Ngưỡng <= 10 kết luận trùng khớp
    "matched_report_id": "rep_987654",
    "matched_image_url": "https://storage.antiscam.vn/evidence/img_01.jpg"
  }
}
```

---

### 2.3. Phân hệ Trực quan hóa Đồ thị (Module B & C)

#### `GET /graph/entity-tree?entity_value=1029384756&max_depth=3`
* **Mô tả:** Trả về cây đồ thị định dạng chuẩn cho Cytoscape.js hiển thị trên Web Frontend.
* **Response (HTTP 200):**
```json
{
  "success": true,
  "data": {
    "elements": {
      "nodes": [
        { "data": { "id": "acc_1029384756", "label": "Tài khoản: 1029384756", "type": "BankAccount", "is_violation": true } },
        { "data": { "id": "phone_0987654321", "label": "SĐT: 0987654321", "type": "PhoneNumber", "is_violation": false } },
        { "data": { "id": "report_001", "label": "Báo cáo cọc trọ lừa đảo", "type": "ScamReport", "is_violation": true } }
      ],
      "edges": [
        { "data": { "id": "e1", "source": "phone_0987654321", "target": "acc_1029384756", "label": "USED_TO_RECEIVE" } },
        { "data": { "id": "e2", "source": "report_001", "target": "acc_1029384756", "label": "REPORTED_AGAINST" } }
      ]
    }
  }
}
```

---

### 2.4. Phân hệ Cảnh báo Khẩn cấp SOS & Phát sóng khu vực (Module A & D)

#### `POST /sos/link-guardian`
* **Mô tả:** Liên kết tài khoản người dùng với người bảo hộ trong gia đình.
* **Request:**
```json
{
  "user_phone": "0912345678",
  "guardian_phone": "0988776655",
  "relationship": "Con trai"
}
```

#### `POST /sos/trigger`
* **Mô tả:** Ứng dụng Android tự động kích hoạt báo động gửi thông báo đẩy đến người bảo hộ khi phát hiện người dùng thao tác giao dịch nguy cơ cực cao.
* **Request:**
```json
{
  "user_id": "uuid-v4-string",
  "suspicious_entity": "1029384756",
  "risk_score": 15.0,
  "incident_type": "HIGH_RISK_CALL_OR_TRANSFER",
  "lat": 10.762622,
  "lng": 106.682333
}
```
* **Response (HTTP 200):**
```json
{
  "success": true,
  "message": "Đã phát tín hiệu SOS đến 2 người bảo hộ liên kết thành công",
  "sent_time": "2026-11-06T08:05:01Z"
}
```

#### `GET /alerts/nearby?lat=10.762622&lng=106.682333&radius_km=3`
* **Mô tả:** Lấy danh sách các vụ việc lừa đảo được xác nhận gần vị trí hiện tại (phục vụ hiển thị trên Web và bắn notification cho Android).
* **Response (HTTP 200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "rep_102",
      "title": "Lừa cọc phòng trọ hẻm 227 Nguyễn Văn Cừ",
      "distance_meters": 450,
      "reported_at": "2026-11-05T14:20:00Z",
      "risk_level": "CRITICAL"
    }
  ]
}
```

---

### 2.5. Phân hệ Tiếp nhận Tố cáo & Khiếu nại (Module A)

#### `POST /reports/submit`
* **Mô tả:** Gửi báo cáo tố cáo kèm ảnh biên lai ngân hàng.
* **Request:** `multipart/form-data`
  * `entity_type`: "bank_account", "phone_number", "domain" hoặc "social_profile"
  * `entity_value`: Giá trị bị tố cáo
  * `incident_type`: "DEPOSIT_SCAM", "TASK_SCAM", "AUTHORITY_IMPERSONATION" hoặc "PHISHING"
  * `description`: Mô tả chi tiết hành vi
  * `evidence_image`: File ảnh ủy nhiệm chi (Bắt buộc)
* **Response (HTTP 201):**
```json
{
  "success": true,
  "data": {
    "report_id": "rep_550e8400",
    "status": "PENDING_VERIFICATION",
    "evidence_phash": "a1b2c3d4e5f60718",
    "message": "Báo cáo đã được tiếp nhận và chuyển đến hàng đợi thẩm định"
  }
}
```

#### `POST /disputes/submit` & `GET /disputes`
* **Mô tả:** Gửi khiếu nại chính chủ gỡ nhãn cảnh báo (số CCCD được băm một chiều SHA-256 `citizen_id_hash`, tự động tính `deadline_at` theo 48 giờ làm việc — `FR-5.3`).

---

### 2.6. Các Endpoint Mở Rộng (Kiểm chứng Sâu & Quản trị — Module A, B)

| Endpoint | Phương thức | Mô tả nghiệp vụ |
| :--- | :---: | :--- |
| `/verify/post` | `POST` | Thẩm định đa phương thức bài đăng (văn bản, VietQR, pHash, NER, đòn tâm lý & What-If) |
| `/verify/url` | `POST` | Chuẩn hóa URL, đối chiếu `malicious_domains` & Google Safe Browsing (kèm dự phòng `NFR-6`) |
| `/verify/qr-image` | `POST` | Giải mã ảnh QR/VietQR tải lên và từ chối ảnh hỏng (`HTTP 400`) |
| `/verify/history` | `GET` | Tra cứu lịch sử các lần kiểm chứng (`FR-2.8`) |
| `/sos/confirm-guardian` | `POST` | Người bảo hộ xác nhận liên kết gia đình hai chiều (`FR-0.2`) |
| `/sos/register-device` | `POST` | Đăng ký `fcm_token` và trạng thái thiết bị phục vụ chuyển phát SOS (`FR-4.2`) |
| `/admin/reports/{id}/moderate` | `POST` | Duyệt/từ chối báo cáo, đồng bộ Neo4j theo mẫu Outbox & phát cảnh báo 3 km (`FR-5.2`) |
| `/admin/outbox/retry` | `POST` | Chạy lại các bản ghi Outbox `FAILED`/`PENDING` sang Neo4j bằng `MERGE` luỹ đẳng |
| `/admin/disputes/{id}/resolve` | `POST` | Chấp nhận/bác bỏ khiếu nại chính chủ trong 48h & gỡ nhãn trên đồ thị (`FR-5.3`) |
| `/admin/banks` & `/admin/banks/{bin}` | `GET/POST/PUT` | Quản lý danh mục ngân hàng Napas, mã BIN và `account_no_regex` (`FR-5.4`) |
| `/admin/configs` | `GET/PUT` | Hiệu chỉnh bộ 4 trọng số rủi ro (ràng buộc tổng `= 1.00`) & ngưỡng phân tầng (`FR-5.5`) |
| `/admin/users/{phone}/status` | `POST` | Khóa tạm (`suspended`) / khóa vĩnh viễn (`banned`) tài khoản vi phạm (`FR-5.6`) |
| `/admin/audit-logs` | `GET` | Truy vấn nhật ký kiểm toán quản trị (`old_values` / `new_values`) |


---

## 3. Hướng dẫn Khởi chạy & Tích hợp Nhanh (Local Integration Runbook)

*(Các sơ đồ tuần tự chi tiết cho luồng kiểm chứng và cuộc gọi/SOS đã được chuẩn hóa tại [PA03_DESIGN.md](PA03_DESIGN.md)).*

### Bước 1: Khởi động hệ thống cơ sở dữ liệu Docker
```bash
# Khởi chạy PostgreSQL (Port 5432) và Neo4j (Port 7474, 7687)
docker compose up -d

# Kiểm tra trạng thái các container đang chạy
docker compose ps
```

### Bước 2: Nạp dữ liệu mẫu ban đầu (Seed Data)
```bash
# Nạp danh sách ngân hàng NAPAS, tài khoản scam và mạng lưới đồ thị mẫu
python scripts/seed_data.py
```

### Bước 3: Chạy Backend FastAPI máy chủ phát triển
```bash
# Cài đặt thư viện môi trường
pip install -r backend/requirements.txt

# Khởi chạy máy chủ với Hot-Reload
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

* **Swagger UI kiểm thử trực tiếp:** `http://localhost:8000/docs`
* **Healthcheck:** `http://localhost:8000/health`
