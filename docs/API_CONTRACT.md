# Đặc tả Giao diện Lập trình Ứng dụng

Tài liệu xác lập hợp đồng giao tiếp REST JSON giữa máy chủ Backend với Web Frontend và ứng dụng Android.

- **Base URL Production:** `https://smartguard-hcmus-api.onrender.com/api/v1`
- **Base URL Cục bộ:** `http://localhost:8000/api/v1`
- **Định dạng dữ liệu:** `application/json`, riêng các endpoint tải tệp dùng `multipart/form-data`
- **Xác thực:** Header `Authorization: Bearer <access_token>` với thuật toán HS256

---

## 1. Quy ước phản hồi chung

### Phản hồi thành công — HTTP `200`, `201`
```json
{
  "success": true,
  "data": {},
  "message": "Mô tả kết quả thực thi"
}
```

### Phản hồi lỗi — HTTP `400`, `401`, `403`, `404`, `422`, `500`, `503`
```json
{
  "detail": {
    "code": "MA_LOI_HE_THONG",
    "message": "Thông báo lỗi chi tiết"
  }
}
```

### Không đọc hoặc không ghi được cơ sở dữ liệu — HTTP `503`

Các API dưới đây trả `503` với mã `DATABASE_UNAVAILABLE` thay vì báo thành công, báo sai mật khẩu hay báo không tìm thấy. Yêu cầu đó chưa được lưu và máy chủ không giữ lại phần nào, trừ thiết bị nhận SOS.

| API | Client làm gì |
| :--- | :--- |
| `/auth/register`, `/auth/google`, `/auth/login` | Giữ nội dung đang nhập, cho thử lại |
| `/auth/me`, `/auth/refresh` | Giữ phiên cũ, thử lại lần sau |
| `/reports/submit`, `/disputes/submit` | Giữ nội dung và ảnh đã chọn, cho gửi lại |
| `/sos/link-guardian`, `/sos/confirm-guardian`, `/sos/unlink-guardian` | Giữ trạng thái cũ trên màn hình, cho thử lại |
| `/sos/register-device` | Tự gửi lại sau. Thiết bị vẫn nhận SOS cho tới khi máy chủ khởi động lại |
| `/admin/reports/{report_id}/moderate`, `/admin/disputes/{dispute_id}/resolve`, `/admin/users/{phone}/status`, `/admin/banks`, `/admin/banks/{bank_bin}`, `/admin/configs` | Giữ ghi chú và biểu mẫu, cho thử lại |

- `/verify/*` và `/sos/trigger` vẫn trả `200` với đủ kết quả khi không ghi được lịch sử tra cứu hoặc nhật ký SOS. Quyết định quản trị đã lưu vẫn có hiệu lực khi không ghi được nhật ký kiểm toán.
- Nội dung mà cơ sở dữ liệu từ chối, ví dụ họ tên quá dài, trả `400 INVALID_DATA`. Gửi lại y nguyên vẫn lỗi, client để người dùng sửa.
- PostgreSQL đã lưu mà Neo4j lỗi thì quyết định vẫn trả thành công với `sync_status` là `FAILED`; `POST /admin/outbox/retry` đồng bộ lại sau.

---

## 2. Danh mục Endpoint

### 2.1. Xác thực và Tài khoản

| Phương thức | Đường dẫn | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/auth/register` | Đăng ký tài khoản mới và đồng bộ xuống bảng `users` |
| `POST` | `/auth/login` | Xác thực mật khẩu PBKDF2, kiểm tra trạng thái khóa và cấp JWT |
| `POST` | `/auth/refresh` | Đổi token còn hạn lấy phiên mới 30 ngày |
| `GET` | `/auth/me` | Giải mã Bearer Token và trả thông tin tài khoản hiện tại |

**Payload `POST /auth/register`:**
```json
{
  "full_name": "Nguyễn Văn A",
  "phone": "0912345678",
  "email": "vana@example.com",
  "password": "Password123@",
  "role": "user"
}
```

`POST /auth/register` trả `400` với mã `PHONE_ALREADY_EXISTS` hoặc `EMAIL_ALREADY_EXISTS` khi số điện thoại, email đã thuộc tài khoản khác. `POST /auth/login` chỉ trả `401 INVALID_CREDENTIALS` khi đã đọc được tài khoản hoặc chắc chắn không có tài khoản.

**Response `POST /auth/login` — HTTP `200`:**
```json
{
  "success": true,
  "data": {
    "access_token": "<jwt-hs256>",
    "token_type": "bearer",
    "expires_in": 2592000,
    "user": {
      "user_id": "uuid",
      "full_name": "Nguyễn Văn A",
      "phone": "0912345678",
      "role": "user"
    }
  },
  "message": "Đăng nhập thành công"
}
```

**Thời hạn phiên:** `expires_in` là 30 ngày (`2592000` giây) với người dùng thường và 24 giờ (`86400` giây) với quản trị viên, áp dụng cả khi đăng nhập Google. Máy chủ đổi hai mức này bằng biến môi trường `USER_TOKEN_EXPIRE_MINUTES` và `ACCESS_TOKEN_EXPIRE_MINUTES`. Token đã cấp giữ nguyên hạn cũ.

**`POST /auth/refresh`:** gửi token hiện tại ở `Authorization`, không cần nội dung. Phản hồi `200` có `data` giống lúc đăng nhập.

| Trả về | Khi nào | Client làm gì |
| :--- | :--- | :--- |
| `200` | Gia hạn được | Lưu phiên mới |
| `401 TOKEN_EXPIRED_OR_INVALID` | Phiên hỏng, đã hết hạn hoặc tài khoản không còn | Xóa phiên, nhắc đăng nhập lại |
| `403 ACCOUNT_SUSPENDED`, `403 ACCOUNT_BANNED` | Tài khoản bị khóa | Giữ phiên cũ, không thử lại trong 24 giờ |
| `403 ADMIN_REFRESH_FORBIDDEN` | Phiên hoặc tài khoản là quản trị viên | Giữ phiên cũ, không thử lại trong 24 giờ |
| `503 DATABASE_UNAVAILABLE` | Máy chủ chưa kiểm tra được tài khoản | Giữ phiên cũ, thử lại lần sau |

**Tài khoản bị khóa:** Khi tài khoản bị khóa tạm còn hạn hoặc bị khóa vĩnh viễn, máy chủ trả `403` với mã `ACCOUNT_SUSPENDED` hoặc `ACCOUNT_BANNED` ngay từ yêu cầu kế tiếp, kể cả với token đã cấp trước đó.

- Bị chặn: đăng nhập, `/auth/me`, `/family/*`, `/sos/guardians`, `/sos/link-guardian`, `/sos/confirm-guardian`, `/sos/unlink-guardian`, `/verify/history`, `/reports/submit`, `/disputes/submit` và mọi API quản trị.
- Vẫn dùng được: các API kiểm chứng `/verify/*` còn lại, `/sos/register-device` và `/push/web/*` để tiếp tục nhận SOS của người thân.
- Khóa tạm tự hết khi qua `suspended_until`. Đổi trạng thái hoặc vai trò trực tiếp trong bảng `users` có tác dụng sau tối đa 60 giây.

---

### 2.2. Kiểm chứng Thực thể và Phân tích Đa phương thức

| Phương thức | Đường dẫn | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/verify/entity` | Nhánh xử lý nhanh kiểm tra số điện thoại, số tài khoản hoặc kèm văn bản |
| `POST` | `/verify/post` | Nhánh phân tích sâu kết hợp trích xuất thực thể, VietQR, URL, pHash, NLP và đồ thị |
| `POST` | `/verify/vietqr` | Giải mã chuỗi EMVCo Napas247 và đánh giá rủi ro tài khoản thụ hưởng |
| `POST` | `/verify/qr-image` | Giải mã trực tiếp tệp ảnh QR tải lên qua `multipart/form-data` |
| `POST` | `/verify/url` | Chuẩn hóa đường dẫn, phát hiện IDN homograph, typosquatting Levenshtein và tên miền giả thương hiệu, cơ quan nhà nước (`gov.vn`, `gov-vn` nằm sai chỗ), điện lực EVN, đối chiếu `malicious_domains` và Google Safe Browsing API v4 |
| `POST` | `/verify/image-phash` | Tính mã băm tri giác 64-bit và so khớp khoảng cách Hamming với kho ảnh vi phạm |
| `POST` | `/verify/receipt` | Kiểm tra dấu hiệu bất thường ảnh biên lai chuyển khoản qua ELA, metadata, pHash, VietQR và cảnh báo kiểm tra số dư |
| `POST` | `/verify/audio` | Phân tích tệp ghi âm, tin nhắn thoại hoặc luồng lời thoại cuộc gọi thời gian thực kết hợp phát hiện kịch bản đe dọa |
| `POST` | `/verify/jobs` | Đẩy tác vụ phân tích nặng vào hàng đợi bất đồng bộ và trả về `job_id` |
| `GET` | `/verify/jobs/{job_id}` | Truy vấn trạng thái và kết quả xử lý của tác vụ bất đồng bộ |
| `GET` | `/verify/history` | Truy vấn lịch sử kiểm chứng theo `user_id` và `limit`. Khi yêu cầu có Bearer token, các API `/verify/*` chỉ ghi và API này chỉ trả lịch sử của chủ token |

**Request `POST /verify/entity`:**
```json
{
  "entity_type": "bank_account",
  "value": "1029384756",
  "bank_code": "970415",
  "content_text": "Chuyển cọc giữ chỗ trước khi xem phòng",
  "channel": "WEB",
  "protection_mode": "STRICT"
}
```

*Trường tùy chọn `protection_mode` dùng chung cho `POST /verify/entity` (khi có `content_text`) và `POST /verify/post`: nhận `STRICT` (mặc định, khắt khe) hoặc `RELAXED` (nới lỏng); giá trị khác trả HTTP `422`. Chế độ này chỉ đổi ngưỡng chấm văn bản, không thay đổi xử lý thực thể đã biết (SĐT, STK, link, ảnh) hay SOS.*

*Link trong nội dung được nhận cả khi không có `http://`. Với đuôi dễ nhầm với chữ thường (`.top`, `.click`, `.vip`...), chỉ nhận khi tên miền có số, gạch nối, đường dẫn, từ 2 tầng trở lên trước đuôi, hoặc chứa tên thương hiệu được bảo vệ. Riêng `.shop`, `.app`, `.link`, `.me`, `.co`, `.cam`, `.tk`, `.ga`, `.cf` thì hai điều kiện cuối không đủ, trừ khi bên trong có đuôi như `.vn`, `.com` (ví dụ `gov.vn.dinhdanh.shop`).*

*STK trong nội dung được nhận cả khi các nhóm số cách nhau bằng một dấu cách (kể cả dấu cách không ngắt), dấu chấm hoặc gạch ngang, và luôn trả về dạng viết liền trong `extracted_entities`. Mã đơn hàng, số tiền, CCCD, mã OTP và tổng đài viết cách nhau thì không tính là STK. Với `/verify/entity`, SĐT và STK trong `value` được bỏ dấu cách, dấu chấm, gạch ngang và đổi đầu `+84`, `84`, `0084` thành `0` trước khi tra; khi không có `content_text`, `entity_value` trả về là số đã chuẩn hóa.*

**Response chuẩn của `/verify/entity` và `/verify/post` — HTTP `200`:**
```json
{
  "success": true,
  "data": {
    "entity_type": "bank_account",
    "entity_value": "1029384756",
    "credit_score": 15.0,
    "risk_level": "CRITICAL",
    "penalties": {
      "graph_penalty": 100.0,
      "psychology_penalty": 40.0,
      "community_penalty": 44.0,
      "image_penalty": 0.0
    },
    "detected_patterns": [],
    "detected_tactics": ["URGENCY", "DEPOSIT"],
    "extracted_entities": {
      "phone_numbers": [],
      "bank_accounts": ["1029384756"],
      "urls": [],
      "social_profiles": []
    },
    "what_if_scenarios": [],
    "trigger_sos": true,
    "graph_depth": 1,
    "message": "Thẩm định thực thể hoàn tất"
  },
  "message": "Thẩm định thực thể hoàn tất"
}
```

**Quy tắc phân tầng `risk_level`:** `SAFE` từ `80.0` đến `100.0`, `CAUTION` từ `50.0` đến `79.9`, `HIGH_RISK` từ `25.0` đến `49.9`, `CRITICAL` dưới `25.0` hoặc khi thực thể liên kết báo cáo vi phạm `APPROVED` trong tối đa 3 bước trên đồ thị.

---

### 2.3. Truy vấn Đồ thị Liên kết

#### `GET /graph/entity-tree?entity_value={value}&max_depth=3`

Trả về danh sách nút và cạnh định dạng chuẩn cho thư viện Cytoscape.js:

```json
{
  "success": true,
  "data": {
    "elements": {
      "nodes": [
        { "data": { "id": "n1", "label": "BankAccount: 1029384756", "type": "BankAccount", "is_violation": true } }
      ],
      "edges": [
        { "data": { "id": "e1", "source": "n2", "target": "n1", "label": "USED_TO_RECEIVE" } }
      ]
    }
  },
  "message": "Truy vấn đồ thị Neo4j thành công"
}
```

---

### 2.4. Bảo hộ Gia đình, SOS và Cảnh báo Khu vực

| Phương thức | Đường dẫn | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/sos/link-guardian` | Gửi yêu cầu liên kết người bảo hộ, chặn tự liên kết và liên kết trùng |
| `POST` | `/sos/confirm-guardian` | Người bảo hộ xác nhận chấp nhận liên kết hai chiều |
| `GET` | `/sos/guardians` | Lấy danh sách người bảo hộ và người được bảo hộ theo `phone`; yêu cầu Bearer token của chính chủ hoặc `admin` |
| `POST` | `/sos/register-device` | Lưu `fcm_token` và trạng thái thiết bị phục vụ chuyển phát đẩy |
| `POST` | `/sos/trigger` | Ghi nhận sự kiện SOS và đẩy thông báo qua Firebase Cloud Messaging HTTP v1. Khi PostgreSQL chậm hoặc lỗi, máy chủ gửi ngay cho người thân đã biết gần nhất: `deliveries` chỉ gồm lượt gửi tính tới lúc trả lời, người tìm thấy sau vẫn được gửi tiếp. Nhật ký SOS được ghi sau khi trả lời |
| `GET` | `/alerts/nearby` | Lấy cảnh báo trong bán kính `radius_km` tính theo khoảng cách Haversine từ `lat`, `lng` |

*`/sos/trigger` xét trạng thái theo tài khoản `user_id` của người gửi, dù có token hay không. SOS do app và web tự gửi khi kết quả nguy hiểm luôn được gửi: `incident_type` là `HIGH_RISK_CALL_OR_TRANSFER`, `MESSAGE_LINK_OR_TRANSFER`, `HIGH_RISK_CONTENT`, `HIGH_RISK_CALL`, `RISKY_BANK_TRANSFER` hoặc `RISKY_QR_TRANSFER`. Các loại khác, gồm `MANUAL_BUTTON`, trả `403 ACCOUNT_SUSPENDED` hoặc `403 ACCOUNT_BANNED` khi người gửi đang bị khóa; client nhắc người dùng gọi thẳng cho người thân.*

---

### 2.5. Tố cáo, Khiếu nại và Quản trị Hệ thống

| Phương thức | Đường dẫn | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/reports/submit` | Tiếp nhận tố cáo qua `multipart/form-data`, tính điểm uy tín người gửi, tự động gắn cờ spam hoặc phá hoại và tính `pHash` |
| `GET` | `/reports` | Lấy danh sách báo cáo gần đây (chỉ quản trị viên) |
| `GET` | `/reports/reputation/{reporter_id}` | Truy vấn điểm uy tín và phân hạng tin cậy của người báo cáo |
| `POST` | `/disputes/submit` | Tiếp nhận khiếu nại chính chủ, băm SHA-256 số CCCD, tự động xác minh gỡ cảnh báo khi đủ căn cứ và tính hạn 48 giờ làm việc |
| `GET` | `/disputes` | Lấy danh sách hồ sơ khiếu nại (chỉ quản trị viên) |
| `POST` | `/admin/reports/{report_id}/moderate` | Duyệt hoặc từ chối báo cáo, đồng bộ Neo4j theo mẫu Outbox và phát cảnh báo khu vực |
| `POST` | `/admin/outbox/retry` | Đồng bộ lại các bản ghi Outbox trạng thái `FAILED` hoặc `PENDING` bằng `MERGE` luỹ đẳng |
| `POST` | `/admin/disputes/{dispute_id}/resolve` | Chấp nhận hoặc bác bỏ khiếu nại và gỡ nhãn trên đồ thị nếu hợp lệ |
| `GET` / `POST` / `PUT` | `/admin/banks` | Quản lý danh mục ngân hàng Napas, mã BIN và `account_no_regex` |
| `GET` / `PUT` | `/admin/configs` | Đọc và cập nhật bộ 4 trọng số rủi ro với ràng buộc tổng bằng `1.00` |
| `POST` | `/admin/users/{phone}/status` | Chuyển trạng thái tài khoản sang `active`, `suspended` hoặc `banned` và ghi kiểm toán |
| `GET` | `/admin/audit-logs` | Truy vấn nhật ký thao tác quản trị |
| `POST` | `/admin/threat-feeds/sync` | Đồng bộ tự động tên miền độc hại mới từ các nguồn công khai vào Supabase và Neo4j |
| `GET` | `/admin/threat-feeds/status` | Xem báo cáo kết quả lần đồng bộ nguồn dữ liệu đe dọa gần nhất |
| `GET` | `/admin/infra/metrics` | Giám sát tỷ lệ trúng bộ đệm tra cứu nóng, hồ kết nối PostgreSQL và hàng đợi tác vụ |

*Lưu ý: Toàn bộ nhóm endpoint `/admin/*` kiểm tra quyền `role == "admin"` trong JWT khi `APP_ENV=production` hoặc khi có header `Authorization`. Vai trò hiện tại của tài khoản cũng phải là `admin`: token của quản trị viên đã bị hạ quyền hoặc không còn tài khoản nhận `403 ADMIN_REQUIRED`, kể cả ở `GET /reports` và `GET /disputes`.*

*`POST /admin/users/{phone}/status` nhận `suspended_until` theo ISO 8601, ví dụ `2027-01-31T18:00:00+07:00` hoặc `2027-01-31T11:00:00Z`; thiếu múi giờ thì hiểu là UTC. Sai định dạng trả `400 INVALID_SUSPENDED_UNTIL`, không lưu được trả `503 DATABASE_UNAVAILABLE`; cả hai trường hợp trạng thái cũ giữ nguyên.*

**Đồng bộ Neo4j khi mất kết nối:** Nếu máy chủ có cấu hình `NEO4J_URI` nhưng không nối được, duyệt báo cáo và chấp nhận khiếu nại vẫn được lưu, `sync_status` trả `FAILED` và cảnh báo vẫn đổi theo dữ liệu PostgreSQL. Yêu cầu đầu tiên sau 30 giây sẽ thử nối lại, không cần khởi động lại máy chủ.

- `POST /admin/outbox/retry`: đồng bộ lại các báo cáo đã duyệt và khiếu nại đã chấp nhận còn `FAILED` hoặc `PENDING`.
- `POST /admin/outbox/retry?force_all=true`: đồng bộ bù toàn bộ báo cáo đã duyệt và khiếu nại đã chấp nhận, kể cả bản ghi đang ghi `SYNCED`. Báo cáo ghi theo lô 100, chạy lại nhiều lần không tạo thêm nút hay cạnh.
- `data` gồm `retried_count` (số bản ghi đã thử), `synced_count`, `failed_count` và `items` (`id` là mã báo cáo, `type` là `REPORT_APPROVAL` hoặc `DISPUTE_ACCEPTED`, `sync_status`). `success` là `false` khi `failed_count > 0`. Mỗi lần gọi ghi một dòng nhật ký `RETRY_OUTBOX`.

---

### 2.6. Giám sát Trạng thái Dịch vụ

- `GET /health`: Kiểm tra trạng thái sống của máy chủ ứng dụng.
- `GET /keepalive`: Kiểm tra nhanh cho tác vụ giữ thức định kỳ; truyền `?db=true` để kiểm tra đồng thời kết nối Supabase PostgreSQL và Neo4j AuraDB. PostgreSQL không trả lời trong khoảng 8 giây thì `postgres` là `error`.
