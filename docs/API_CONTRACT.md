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
| `/sos/unregister-device`, `/family/*` | Giữ trạng thái cũ, cho thử lại |
| `/admin/reports/{report_id}/moderate`, `/admin/disputes/{dispute_id}/resolve`, `/admin/users/{phone}/status`, `/admin/banks`, `/admin/banks/{bank_bin}`, `/admin/configs` | Giữ ghi chú và biểu mẫu, cho thử lại |
| `/admin/official-domains`, `/admin/malicious-domains`, `/admin/malicious-domains/check` | Giữ ô nhập, cho thử lại |
| `/verify/history` khi có `q` hoặc `cursor` | Giữ danh sách đang hiện, báo chưa tìm được, cho thử lại |
| `/verify/offline-list` | Dùng tiếp danh sách cũ trên máy |

- Cơ sở dữ liệu chưa chạy `backend/init-db/07-domains.sql` thì các API `/admin/official-domains` và `/admin/malicious-domains` trả `503 DATABASE_NEEDS_UPDATE`. Mọi API khác chạy bình thường.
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
| `POST` | `/verify/qr` | Phân loại chuỗi QR (`vietqr`, `group_invite`, `link`, `text`, `unsupported`) và điều phối kiểm tra tương ứng, không tự mở link |
| `POST` | `/verify/qr-image` | Giải mã trực tiếp tệp ảnh QR tải lên qua `multipart/form-data`, kèm phân loại `qr_kind` |
| `POST` | `/verify/image` | Kiểm tra ảnh không cần kèm chữ qua OCR cục bộ, giải mã QR/VietQR và so khớp kho ảnh lừa đảo `pHash` |
| `POST` | `/verify/url` | Chuẩn hóa đường dẫn, phát hiện IDN homograph, typosquatting Levenshtein và tên miền giả thương hiệu, cơ quan nhà nước (`gov.vn`, `gov-vn` nằm sai chỗ), điện lực EVN, đối chiếu `malicious_domains` và Google Safe Browsing API v4 |
| `POST` | `/verify/image-phash` | Tính mã băm tri giác 64-bit và so khớp khoảng cách Hamming với kho ảnh vi phạm |
| `POST` | `/verify/receipt` | Kiểm tra dấu hiệu bất thường ảnh biên lai chuyển khoản qua ELA, metadata, pHash, VietQR và cảnh báo kiểm tra số dư |
| `POST` | `/verify/audio` | Phân tích tệp ghi âm, tin nhắn thoại hoặc luồng lời thoại cuộc gọi thời gian thực kết hợp phát hiện kịch bản đe dọa |
| `POST` | `/verify/jobs` | Đẩy tác vụ phân tích nặng vào hàng đợi bất đồng bộ và trả về `job_id` |
| `GET` | `/verify/jobs/{job_id}` | Truy vấn trạng thái và kết quả xử lý của tác vụ bất đồng bộ |
| `GET` | `/verify/history` | Truy vấn lịch sử kiểm chứng theo `user_id` và `limit`, tìm theo từ khóa `q`, xem trang sau bằng `cursor`. Khi yêu cầu có Bearer token, các API `/verify/*` chỉ ghi và API này chỉ trả lịch sử của chủ token |
| `GET` | `/verify/offline-list` | Danh sách SĐT, STK đã duyệt ở dạng băm để app tra ngay trên máy khi mất mạng |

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

**Trường mới, đều tùy chọn (client cũ bỏ qua được).** Có ở `data` của `/verify/entity`, `/verify/post`, `/verify/url`, ở `data.account_verification` của `/verify/vietqr` và ở `data.verification` của `/verify/audio`:

```json
{
  "score_explanation": {
    "base_score": 100.0,
    "components": [
      { "key": "graph", "label": "Liên kết đồ thị", "penalty": 80.0, "weight": 0.4, "deduction": 32.0,
        "evidence": ["Cách tố cáo đã duyệt 2 bước: 190000000702 → 0900000701 → Tố cáo đã duyệt"] },
      { "key": "psychology", "label": "Kịch bản thao túng", "penalty": 0.0, "weight": 0.25, "deduction": 0.0, "evidence": [] },
      { "key": "community", "label": "Báo cáo cộng đồng", "penalty": 60.0, "weight": 0.2, "deduction": 12.0,
        "evidence": ["190000000702 có liên hệ với tố cáo của cộng đồng"] },
      { "key": "image", "label": "Ảnh trùng lặp", "penalty": 0.0, "weight": 0.15, "deduction": 0.0, "evidence": [] }
    ],
    "adjustments": [
      { "code": "LINKED_TO_REPORT", "label": "Chỉ cách tố cáo đã duyệt 2 bước nên luôn xếp mức Nguy hiểm",
        "deduction": 0.0, "risk_level": "CRITICAL" }
    ],
    "final_score": 56.0,
    "risk_level": "CRITICAL"
  },
  "graph_path": {
    "steps": 2,
    "nodes": [
      { "id": "n0", "type": "bank_account", "label": "190000000702", "incident_type": null, "incident_label": null },
      { "id": "n1", "type": "phone_number", "label": "0900000701", "incident_type": null, "incident_label": null },
      { "id": "n2", "type": "report", "label": "Tố cáo đã duyệt", "incident_type": "DEPOSIT_SCAM", "incident_label": "Lừa cọc" }
    ],
    "edges": [
      { "source": "n0", "target": "n1", "label": "Chung thông tin liên hệ" },
      { "source": "n1", "target": "n2", "label": "Bị nêu trong tố cáo" }
    ]
  },
  "graph_note": null
}
```

- **Giải thích điểm (`score_explanation`).** `base_score` trừ mọi `deduction` trong `components` và `adjustments` luôn bằng `final_score`, và `final_score` luôn bằng `credit_score`. Client hiện nguyên `label`, `weight`, `deduction` và `evidence` máy chủ trả, không tự nhân lại, để web và app giống nhau. `/verify/url` có một thành phần duy nhất `link` ("Đường dẫn", trọng số `1.0`).
- **`adjustments`** nói vì sao điểm bị hạ thêm hoặc mức cảnh báo bị nâng (`deduction` bằng `0`). `code` gồm `REPORTED`, `LINKED_TO_REPORT`, `SCAM_TACTICS`, `LINK_IN_CONTENT`, `DANGEROUS_LINK`, `SYNTHETIC_VOICE`, `CALL_COERCION`; gặp mã lạ thì vẫn hiện `label`.
- **Đường đi (`graph_path`).** `null` khi không có liên kết hoặc không dựng được đường. `type` của nút là `phone_number`, `bank_account`, `domain`, `social_profile`, `image` hoặc `report`. Nút đầu là đối tượng đang tra, nút cuối luôn là tố cáo đã duyệt. Không có mã tố cáo, mô tả hay người tố cáo.
- **Cách đếm bước.** Một bước là một cạnh, đếm từ đối tượng đang tra tới tố cáo đã duyệt: bị nêu thẳng trong tố cáo là 1 bước, liên kết với một đối tượng như vậy là 2 bước, thêm một đối tượng nữa là 3 bước. `graph_path.steps` bằng `graph_depth` và bằng số phần tử của `edges`. Điểm phạt đồ thị theo bước là `100`, `80`, `50`; từ 4 bước trở lên không tính. Có nhiều đường thì lấy đường ngắn nhất. Đường đi chỉ qua tố cáo `APPROVED` và không bao giờ đi qua người tố cáo: chung người tố cáo không phải là liên kết.
- **`graph_note`** là câu để hiện cho người dùng khi máy chủ chưa xem được các mối liên kết (Neo4j ngắt). Kết quả và điểm vẫn có, dựa trên danh sách đã bị tố cáo trong PostgreSQL.
- **`what_if_scenarios`** có từ 3 bước theo thứ tự ("Bước 1: ...") khi `risk_level` là `HIGH_RISK` hoặc `CRITICAL`, đúng với loại vừa kiểm: SĐT nói về cuộc gọi, STK và VietQR nói về chuyển tiền, link nói về trang giả. Mức `SAFE` luôn là danh sách rỗng. Các bước lấy từ bộ luật có sẵn nên không cần dịch vụ ngoài; kiểm cuộc gọi đang diễn ra không bao giờ gọi Gemini.

*`/verify/url` có thêm `credit_score`, `risk_level`, `graph_depth` và các trường trên. Tên miền nằm trong tố cáo đã duyệt hoặc liên kết với tố cáo đã duyệt trong 3 bước thì `is_malicious` là `true`; nếu không có dấu hiệu nào khác thì `threat_type` là `REPORTED_LINK`. `data.account_verification` của `/verify/vietqr` có thêm `what_if_scenarios` và `graph_depth`.*

**Quy tắc phân tầng `risk_level`:** `SAFE` từ `80.0` đến `100.0`, `CAUTION` từ `50.0` đến `79.9`, `HIGH_RISK` từ `25.0` đến `49.9`, `CRITICAL` dưới `25.0` hoặc khi thực thể liên kết báo cáo vi phạm `APPROVED` trong tối đa 3 bước trên đồ thị. Đây là ngưỡng mặc định; ngưỡng đang dùng lấy ở `GET /scoring/config`.

#### `GET /scoring/config`

Trọng số và ngưỡng đang dùng để chấm điểm. Không cần đăng nhập và chỉ có hai nhóm số này, các cấu hình khác không trả ra. Không gọi được thì client dùng đúng các số mặc định dưới đây:

```json
{
  "success": true,
  "data": {
    "weights": { "graph": 0.4, "psychology": 0.25, "community": 0.2, "image": 0.15 },
    "thresholds": { "safe": 80.0, "caution": 50.0, "high_risk": 25.0 }
  },
  "message": "Lấy trọng số và ngưỡng chấm điểm thành công"
}
```

Điểm từ `safe` trở lên là `SAFE`, từ `caution` là `CAUTION`, từ `high_risk` là `HIGH_RISK`, còn lại là `CRITICAL`. Kết quả đã có `risk_level` thì dùng `risk_level`, vì mức có thể được nâng theo `adjustments`.

**Link rút gọn ở `POST /verify/url` và `POST /verify/post`:** với link của các dịch vụ rút gọn đã biết (`bit.ly`, `tinyurl.com`, `t.co`, `bom.so`...), máy chủ xem link dẫn tới đâu rồi chấm theo trang đích. Máy chủ chỉ mở link của các dịch vụ này, chỉ đọc tiêu đề phản hồi, theo tối đa 5 lần chuyển hướng trong tổng cộng 3 giây cho cả nội dung và không nối tới địa chỉ nằm ngoài Internet công cộng. Link thường và lời thoại cuộc gọi đang diễn ra thì không mở gì.

`POST /verify/url` trả thêm ba trường, chỉ có khi link là link rút gọn. App cũ bỏ qua ba trường này mà vẫn nhận đúng mức cảnh báo.

| Trường | Ý nghĩa |
| :--- | :--- |
| `is_short_link` | `true` |
| `destination_domain` | Tên miền trang đích để hiện cho người dùng, `null` khi chưa xem được |
| `destination_url` | Địa chỉ trang đích đã bỏ phần sau dấu `?`, `null` khi chưa xem được |

- `domain` và `normalized_url` vẫn là của link rút gọn. `is_malicious`, `threat_type`, `target_brand`, `url_penalty` và `is_whitelisted` tính theo trang đích.
- Chưa xem được trang đích: `url_penalty` ít nhất là `40.0` (mức Thận trọng), `is_whitelisted` là `false`, `is_partial_result` là `true`. Client ghi rõ "chưa xem được trang đích", không hiện An toàn.
- `POST /verify/post`: `detected_patterns` nêu tên miền trang đích, hoặc `Link rút gọn bit.ly: chưa xem được trang đích`.

**Quy tắc phân tầng `risk_level`:** `SAFE` từ `80.0` đến `100.0`, `CAUTION` từ `50.0` đến `79.9`, `HIGH_RISK` từ `25.0` đến `49.9`, `CRITICAL` dưới `25.0` hoặc khi thực thể liên kết báo cáo vi phạm `APPROVED` trong tối đa 3 bước trên đồ thị.

#### `GET /verify/history?user_id={user_id}&limit=20&q={từ khóa}&cursor={next_cursor}`

| Tham số | Ý nghĩa |
| :--- | :--- |
| `limit` | Số mục mỗi trang, từ 1 đến 100, mặc định 20 |
| `q` | Từ khóa, tối đa 100 ký tự. Mục khớp phải chứa đủ mọi từ, không phân biệt hoa thường, dấu và thứ tự. Tìm trong nội dung, loại (`sđt`, `stk`, `qr`, `link`, `nội dung`) và mức (`an toàn`, `chưa rõ`, `thận trọng`, `nguy cơ cao`, `nguy hiểm`). Từ 3 chữ số trở lên thì so theo dãy số, viết cách hay liền đều được. Mọi ký tự, kể cả `%` và `_`, được hiểu đúng như đã gõ |
| `cursor` | Lấy nguyên từ `next_cursor` của trang trước. Sai dạng trả `400 INVALID_CURSOR` |

- Phản hồi có thêm `next_cursor` cạnh `data`: `null` khi đã hết. Mục mới thêm trong lúc đang xem không làm trang sau bị trùng hay sót.
- Gọi không có `q` và `cursor` thì `data` như trước.
- `q` và `cursor` cần Bearer token của chủ lịch sử, kể cả khi `HISTORY_REQUIRE_AUTH` tắt; thiếu token trả `401 HISTORY_AUTH_REQUIRED`.
- Nội dung tin nhắn, bài đăng và lời thoại chỉ lưu 120 ký tự đầu, dãy từ 8 chữ số trở lên chỉ còn 3 số cuối (`***678`), trừ số tiền và ngày tháng.

#### `GET /verify/offline-list`

```json
{
  "success": true,
  "data": {
    "version": "9f2c41d07be35a68",
    "algorithm": "SHA-256",
    "prefix": "smartguard-offline-v1",
    "phones": ["4babbb4947f556fab9c7dba652a1b5b9ba58923cc56e60a1dc04920a87551865"],
    "accounts": ["687f6969af1cef6087e0d2707f85f48cf38b81f59ad7a6611d8f3b4eff8151f9"],
    "total": 2,
    "truncated": false
  },
  "message": "Lấy danh sách tra cứu khi mất mạng thành công"
}
```

**Cách băm:** SHA-256 của chuỗi UTF-8 `{prefix}:{loại}:{số}`, viết bằng chữ số hex thường.

| Loại | Chuẩn hóa số trước khi băm | Ví dụ chuỗi đem băm | Kết quả |
| :--- | :--- | :--- | :--- |
| `phone` | Bỏ dấu cách, `.`, `-`, `(`, `)`; đổi đầu `+84`, `0084` hoặc `84` (khi sau đó còn 9 hay 10 chữ số) thành `0` | `smartguard-offline-v1:phone:0900000123` | `4babbb4947f556fab9c7dba652a1b5b9ba58923cc56e60a1dc04920a87551865` |
| `account` | Bỏ dấu cách, `.`, `-`; đổi chữ cái thành chữ hoa | `smartguard-offline-v1:account:970400000123` | `687f6969af1cef6087e0d2707f85f48cf38b81f59ad7a6611d8f3b4eff8151f9` |

- Danh sách gồm số có báo cáo đã duyệt và chưa được gỡ nhãn, tối đa 5.000 mục, ưu tiên số bị báo gần nhất. Còn số nằm ngoài danh sách thì `truncated` là `true`. File đầy khoảng 335 KB.
- Phản hồi có `ETag`. App gửi lại giá trị đó trong `If-None-Match`; danh sách chưa đổi thì nhận `304` không có nội dung và coi như vừa cập nhật xong. Giờ cập nhật hiện cho người dùng là giờ app nhận `200` hoặc `304`.
- Mỗi lần nhận `200` thì thay toàn bộ danh sách cũ, nhờ vậy số đã gỡ nhãn biến mất. Lỗi mạng, `503` hay nội dung không đọc được thì giữ danh sách cũ.
- `prefix` khác giá trị app biết thì cách băm đã đổi: giữ danh sách cũ, không so khớp với danh sách mới.
- Không có trong danh sách không có nghĩa là an toàn, app không hiện An toàn khi chỉ tra ngoại tuyến.
- SĐT chỉ có 10 chữ số nên người có danh sách vẫn thử được từng số để tìm ra số gốc. Băm chỉ tránh lộ số khi ai đó tình cờ mở file, không phải mã hóa. Danh sách chỉ chứa số đã bị cảnh báo công khai qua `/verify/entity`, không có tên, nội dung báo cáo hay thông tin người báo.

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
        { "data": { "id": "n1", "label": "190000000511", "value": "190000000511", "type": "BankAccount", "is_violation": true } },
        { "data": { "id": "n2", "label": "Tố cáo đã duyệt (Lừa cọc)", "value": "Tố cáo đã duyệt (Lừa cọc)", "type": "ScamReport", "is_violation": true } }
      ],
      "edges": [
        { "data": { "id": "e1", "source": "n2", "target": "n1", "label": "TARGETS_ACCOUNT" } }
      ]
    }
  },
  "message": "Truy vấn đồ thị Neo4j thành công"
}
```

Đồ thị là công khai nên chỉ có tố cáo `APPROVED`, nút tố cáo chỉ ghi loại lừa đảo, không có nội dung mô tả, và không có nút người tố cáo. `type` gồm `PhoneNumber`, `BankAccount`, `Domain`, `SocialProfile`, `ImageHash` và `ScamReport`. Hai tố cáo dùng cùng một ảnh thì nối với nhau qua nút `ImageHash` bằng cạnh `CONTAINS_IMAGE`.

Khi Neo4j không trả lời, máy chủ dựng cây từ các tố cáo đã duyệt kể từ lần khởi động gần nhất.

---

### 2.4. Bảo hộ Gia đình, SOS và Cảnh báo Khu vực

| Phương thức | Đường dẫn | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/sos/link-guardian` | Gửi yêu cầu liên kết người bảo hộ, chặn tự liên kết và liên kết trùng |
| `POST` | `/sos/confirm-guardian` | Người bảo hộ xác nhận chấp nhận liên kết hai chiều |
| `GET` | `/sos/guardians` | Lấy danh sách người bảo hộ và người được bảo hộ theo `phone`; yêu cầu Bearer token của chính chủ hoặc `admin` |
| `POST` | `/sos/register-device` | Lưu `fcm_token` và trạng thái thiết bị phục vụ chuyển phát đẩy. Trường tùy chọn: `device_id`, `capabilities` |
| `POST` | `/sos/unregister-device` | Máy vừa đăng xuất thôi nhận SOS của tài khoản; yêu cầu Bearer token của chính chủ |
| `POST` | `/sos/trigger` | Ghi nhận sự kiện SOS và đẩy thông báo qua Firebase Cloud Messaging HTTP v1. Khi PostgreSQL chậm hoặc lỗi, máy chủ gửi ngay cho người thân đã biết gần nhất: `deliveries` chỉ gồm lượt gửi tính tới lúc trả lời, người tìm thấy sau vẫn được gửi tiếp. Nhật ký SOS được ghi sau khi trả lời |
| `GET` | `/alerts/nearby` | Lấy cảnh báo trong bán kính `radius_km` tính theo khoảng cách Haversine từ `lat`, `lng`. Không gửi `lat`, `lng` thì trả mọi cảnh báo gần đây |
| `GET` | `/family` | Gia đình của `phone`, lời mời đang chờ và cài đặt từng thành viên |
| `POST` | `/family/invite` | Mời bằng số điện thoại |
| `POST` | `/family/my-code` | Tạo mã QR của tôi để người thân quét mời |
| `POST` | `/family/invite-by-code` | Mời chủ nhân của mã vừa quét |
| `POST` | `/family/respond` | Đồng ý hoặc từ chối lời mời |
| `POST` | `/family/history-access` | Cho hoặc thôi cho một người thân xem lịch sử cảnh báo của tôi |
| `GET` | `/family/history` | Cảnh báo nguy hiểm của người thân đã cho phép tôi xem |
| `POST` | `/family/mute`, `/family/leave`, `/family/remove` | Tắt tiếng một người, rời gia đình, xóa thành viên |

*`/sos/trigger` xét trạng thái theo tài khoản `user_id` của người gửi, dù có token hay không. SOS do app và web tự gửi khi kết quả nguy hiểm luôn được gửi: `incident_type` là `HIGH_RISK_CALL_OR_TRANSFER`, `MESSAGE_LINK_OR_TRANSFER`, `HIGH_RISK_CONTENT`, `HIGH_RISK_CALL`, `RISKY_BANK_TRANSFER` hoặc `RISKY_QR_TRANSFER`. Các loại khác, gồm `MANUAL_BUTTON`, trả `403 ACCOUNT_SUSPENDED` hoặc `403 ACCOUNT_BANNED` khi người gửi đang bị khóa; client nhắc người dùng gọi thẳng cho người thân.*

#### Thông báo Firebase

Mọi thông báo chỉ có phần `data`, mọi giá trị là chuỗi. App đọc `type` trước; `type` lạ thì bỏ qua.

| `type` | Gửi tới đâu | Trường trong `data` |
| :--- | :--- | :--- |
| `SOS` | Token từng máy của người thân | Các trường SOS như trước, thêm `type`. App coi thông báo không có `type` là SOS |
| `AREA_ALERT` | Topic `area-alerts-v1` | `alert_id`, `title`, `body`, `lat`, `lng`, `radius_m`, `risk_level`, `reported_at` |
| `FAMILY_INVITE` | Token của máy đã khai báo `FAMILY_INVITE` | `title`, `body`, `family_id`, `invited_by_phone` |

Ví dụ `AREA_ALERT`:
```json
{
  "type": "AREA_ALERT",
  "alert_id": "43ae0c34-e5db-4dae-a81d-d76979304ba6",
  "title": "Cảnh báo lừa đảo gần bạn",
  "body": "Lừa đặt cọc. Mở SmartGuard để xem trên bản đồ.",
  "lat": "21.03",
  "lng": "105.85",
  "radius_m": "3000",
  "risk_level": "CRITICAL",
  "reported_at": "2026-12-31T06:41:24.262963+00:00"
}
```

- App bật cảnh báo khu vực thì đăng ký topic `area-alerts-v1` (`FirebaseMessaging.subscribeToTopic`), tắt thì hủy đăng ký. Máy chủ không gửi loại này vào token từng máy.
- Khi nhận, app tự đo khoảng cách từ vị trí của máy tới `lat`, `lng` và chỉ hiện khi không quá `radius_m`. Tọa độ đã làm tròn 2 chữ số thập phân (lệch tối đa khoảng 0,8 km). App không gửi vị trí của người dùng lên máy chủ.
- Mỗi báo cáo gửi một thông báo lúc chuyển sang `APPROVED` và có vị trí. Duyệt lại, sửa vị trí, từ chối hay `/admin/outbox/retry` không gửi thêm. App vẫn nên bỏ qua `alert_id` đã hiện.
- `AREA_ALERT` và `FAMILY_INVITE` là thông báo thường. Chỉ `SOS` mới mở màn hình đỏ.
- Trình duyệt đăng ký `/push/web/subscribe` cũng nhận `FAMILY_INVITE` dạng thông báo thường, có thêm `url` là `/family`.

#### Thiết bị và đăng xuất

**Request `POST /sos/register-device`:**
```json
{
  "user_phone": "0900000001",
  "fcm_token": "<token-firebase>",
  "device_state": "ONLINE",
  "device_id": "b7c1f0a2-5a0e-4a53-9f0e-0f5f7a1c2d3e",
  "capabilities": ["FAMILY_INVITE"]
}
```

- `device_id` (tùy chọn): mã app tự sinh một lần khi cài, 8 đến 64 ký tự gồm chữ, số, `-`, `_`. Không dùng số máy hay IMEI. Mỗi tài khoản giữ tối đa 5 máy mới nhất và SOS gửi tới tất cả các máy đó. App không gửi `device_id` thì tài khoản giữ một máy như trước.
- `capabilities` (tùy chọn): loại thông báo app hiển thị đúng được. Hiện có `FAMILY_INVITE`. Không khai báo thì máy chỉ nhận `SOS`.
- Một `fcm_token` chỉ thuộc một tài khoản. Tài khoản khác đăng ký cùng token thì tài khoản cũ thôi gửi SOS tới máy đó.

**Request `POST /sos/unregister-device`:** `{"user_phone": "0900000001", "fcm_token": "<token-firebase>"}`. Phản hồi `data` gồm `user_phone` và `removed` (`false` khi máy đã được gỡ từ trước, vẫn là `200`). Các máy khác của tài khoản vẫn nhận SOS.

| Trả về | Khi nào | App làm gì |
| :--- | :--- | :--- |
| `200` | Đã gỡ | Xóa phiên |
| Lỗi mạng, `503 DATABASE_UNAVAILABLE` | Chưa gỡ được | Vẫn đăng xuất trên máy, giữ riêng `user_phone`, `fcm_token` và token đăng nhập cũ để gửi lại khi có mạng, gửi được thì xóa |
| `401` | Thiếu token hoặc phiên đã hết hạn | Gọi `FirebaseMessaging.deleteToken()`, máy chủ tự bỏ token cũ ở lần gửi kế tiếp |
| `403 SOS_IDENTITY_MISMATCH` | Token của tài khoản khác | Không gửi lại |

Đăng nhập tài khoản khác trên cùng máy thì gọi `/sos/register-device` với tài khoản mới như bình thường.

#### Mã mời gia đình

**Response `POST /family/my-code`** với nội dung `{"phone": "0900000001"}`:
```json
{
  "success": true,
  "data": {
    "code": "SGF1.<16 ký tự>.<10 chữ số>.<22 ký tự>",
    "qr": ["1111111001...", "1000001011..."],
    "expires_in_sec": 600,
    "expires_at": "2026-12-31T06:51:24+00:00"
  },
  "message": "Đã tạo mã của bạn"
}
```

- `qr` là các hàng của hình QR đã mã hóa sẵn `code`: `1` là ô đen, `0` là ô trắng, chưa gồm viền trắng (client chừa viền 4 ô). App có thể tự vẽ QR từ `code`.
- Mã có chữ ký của máy chủ, hết hạn sau 10 phút, dùng một lần, không chứa số điện thoại hay tên. Client không tự đọc ý nghĩa của mã và không lưu mã.
- Người muốn mời quét mã rồi gọi `POST /family/invite-by-code` với `{"phone": "<số của người quét>", "code": "<nội dung quét được>"}`. Phản hồi giống `/family/invite`. Chủ nhân của mã nhận lời mời và phải bấm đồng ý qua `/family/respond` mới vào gia đình.

| Mã lỗi | Khi nào |
| :--- | :--- |
| `400 INVITE_CODE_INVALID` | Không phải mã mời của SmartGuard |
| `410 INVITE_CODE_EXPIRED` | Mã quá 10 phút |
| `409 INVITE_CODE_USED` | Mã đã dùng |
| `400 CANNOT_INVITE_SELF` | Quét mã của chính mình |
| `409 ALREADY_MEMBER` | Người đó đã ở trong gia đình |
| `409 ALREADY_INVITED`, `409 IN_OTHER_FAMILY`, `409 FAMILY_FULL`, `403 FAMILY_OWNER_ONLY` | Như khi mời bằng số điện thoại |
| `429 TOO_MANY_INVITES` | Một người gửi quá 20 lời mời trong một giờ, tính chung hai cách mời |

Mời lại cùng một người trong vòng một giờ thì lời mời vẫn được tạo nhưng không gửi thêm thông báo.

#### Cho người thân xem lịch sử cảnh báo

- Mặc định tắt. Chỉ chủ lịch sử bật được, cho từng người: `POST /family/history-access` với `{"phone": "<tôi>", "member_phone": "<người được xem>", "allowed": true}`. Tắt có tác dụng từ yêu cầu kế tiếp.
- Mỗi thành viên trong `GET /family` có `can_view_my_history` (người này xem được lịch sử của tôi) và `shares_history_with_me` (tôi xem được lịch sử của người này).
- `GET /family/history?phone=<tôi>&member_phone=<người thân>&limit=20` trả `data.items`, mỗi mục chỉ có `entity_type`, `label`, `risk_level`, `created_at` và chỉ gồm kết quả `CRITICAL`. Không có số điện thoại, số tài khoản, nội dung tin nhắn hay lý do.
- Chưa được cho phép trả `403 HISTORY_NOT_SHARED`. Rời gia đình hoặc bị xóa thì mọi quyền xem giữa người đó và gia đình bị gỡ, vào lại phải bật lại.

*`/family/my-code`, `/family/invite-by-code`, `/family/history-access`, `/family/history` và `/sos/unregister-device` chỉ nhận token của chính `phone` trong yêu cầu, kể cả với quản trị viên. Ba chức năng mã mời, cho xem lịch sử và `FAMILY_INVITE` cần chạy `backend/init-db/06-family.sql`; chưa chạy thì mã mời và bật quyền xem trả `503 FAMILY_FEATURE_NOT_READY`, các chức năng cũ chạy như trước.*

#### Vị trí của cảnh báo khu vực

- `lat`, `lng` trong `/alerts/nearby` và `AREA_ALERT` đã làm tròn 2 chữ số thập phân. Số điện thoại, số tài khoản và email trong `title` được thay bằng `•••`.
- Không gửi `lat`, `lng` thì `distance_meters` là `null` và client tự đo khoảng cách. App Android dùng cách này để không gửi vị trí của người dùng. Chỉ gửi một trong hai trả `400 INCOMPLETE_LOCATION`.
- Cảnh báo theo nhóm trường hoặc ký túc xá (một phần của `FR-4.1`) chưa làm: trường `community_group` chưa được dùng để chọn người nhận.

---

### 2.5. Tố cáo, Khiếu nại và Quản trị Hệ thống

| Phương thức | Đường dẫn | Mô tả |
| :---: | :--- | :--- |
| `POST` | `/reports/submit` | Tiếp nhận tố cáo qua `multipart/form-data`, tính điểm uy tín người gửi, tự động gắn cờ spam hoặc phá hoại và tính `pHash` |
| `GET` | `/reports` | Lấy danh sách báo cáo gần đây (chỉ quản trị viên), kèm đối tượng gợi ý và đối tượng đã xác nhận |
| `GET` | `/reports/reputation/{reporter_id}` | Truy vấn điểm uy tín và phân hạng tin cậy của người báo cáo |
| `POST` | `/disputes/submit` | Tiếp nhận khiếu nại chính chủ qua `multipart/form-data` kèm ảnh CCCD hai mặt, băm SHA-256 số CCCD, tự động xác minh gỡ cảnh báo khi đủ căn cứ và tính hạn 48 giờ làm việc |
| `GET` | `/disputes/mine` | Hồ sơ khiếu nại của tài khoản đang đăng nhập |
| `GET` | `/disputes/{dispute_id}` | Một hồ sơ của chính mình; tài khoản khác nhận `403` |
| `POST` | `/disputes/track` | Xem tình trạng bằng mã hồ sơ và số điện thoại đã gửi, không cần đăng nhập |
| `GET` | `/disputes` | Lấy danh sách hồ sơ khiếu nại, hồ sơ quá hạn đứng đầu (chỉ quản trị viên) |
| `GET` | `/admin/disputes/{dispute_id}/documents` | Đường dẫn tạm (10 phút) để xem ảnh giấy tờ |
| `GET` / `POST` | `/admin/reports/{report_id}/receipt-check` | Xem kết quả đã lưu / đọc số tài khoản trên biên lai và so với số bị tố cáo |
| `GET` | `/admin/users` | Danh sách người dùng: `q` (tên hoặc số điện thoại), `status`, `page`, `page_size` (tối đa 50) |
| `GET` | `/admin/users/{user_id}/phone` | Xem đủ số điện thoại của một người, có ghi nhật ký |
| `POST` | `/admin/reports/{report_id}/moderate` | Duyệt hoặc từ chối báo cáo, đồng bộ Neo4j theo mẫu Outbox và phát cảnh báo khu vực |

| `POST` | `/disputes/submit` | Tiếp nhận khiếu nại chính chủ, băm SHA-256 số CCCD, tự động xác minh gỡ cảnh báo khi đủ căn cứ và tính hạn 48 giờ làm việc |
| `GET` | `/disputes` | Lấy danh sách hồ sơ khiếu nại (chỉ quản trị viên) |
| `POST` | `/admin/reports/{report_id}/moderate` | Duyệt hoặc từ chối báo cáo, đồng bộ Neo4j theo mẫu Outbox và phát cảnh báo khu vực khi báo cáo có vị trí |
| `POST` | `/admin/outbox/retry` | Đồng bộ lại các bản ghi Outbox trạng thái `FAILED` hoặc `PENDING` bằng `MERGE` luỹ đẳng |
| `POST` | `/admin/disputes/{dispute_id}/resolve` | Chấp nhận hoặc bác bỏ khiếu nại và gỡ nhãn trên đồ thị nếu hợp lệ |
| `GET` / `POST` / `PUT` | `/admin/banks` | Quản lý danh mục ngân hàng Napas, mã BIN, `account_no_regex` và `logo_url` |
| `GET` / `PUT` | `/admin/configs` | Đọc và cập nhật bộ 4 trọng số rủi ro với ràng buộc tổng bằng `1.00` |
| `POST` | `/admin/users/{phone}/status` | `{phone}` là số điện thoại hoặc `user_id`. Chuyển trạng thái tài khoản sang `active`, `suspended` hoặc `banned` và ghi kiểm toán |
| `GET` | `/admin/audit-logs` | Truy vấn nhật ký thao tác quản trị |
| `POST` | `/admin/threat-feeds/sync` | Đồng bộ tự động tên miền độc hại mới từ các nguồn công khai vào Supabase và Neo4j |
| `GET` | `/admin/threat-feeds/status` | Xem báo cáo kết quả lần đồng bộ nguồn dữ liệu đe dọa gần nhất |
| `GET` / `POST` | `/admin/official-domains` | Xem và thêm trang chính thức |
| `PUT` | `/admin/official-domains/{domain}` | Bật, tắt hoặc sửa ghi chú một trang chính thức |
| `GET` | `/admin/malicious-domains` | Tên miền lừa đảo đang bị cảnh báo, kèm tình trạng hoạt động và lần kiểm gần nhất |
| `POST` | `/admin/malicious-domains/check` | Kiểm tra tối đa 20 tên miền lừa đảo lâu chưa kiểm |
| `GET` | `/admin/infra/metrics` | Giám sát tỷ lệ trúng bộ đệm tra cứu nóng, hồ kết nối PostgreSQL và hàng đợi tác vụ |

**Nơi xảy ra vụ việc:** `/reports/submit` nhận hai trường form tùy chọn `lat`, `lng`; phản hồi có thêm `has_location`. Vị trí chỉ do người gửi chọn, client không tự gắn GPS. `GET /reports` trả `lat`, `lng` cho quản trị viên, là `null` khi không có.

- `/admin/reports/{report_id}/moderate` nhận `lat`, `lng` để sửa hoặc thêm vị trí, `remove_location: true` để bỏ. Không gửi gì thì giữ vị trí người tố cáo đã chọn. Không có tọa độ mặc định.
- Duyệt báo cáo không có vị trí vẫn thành công, `area_alert` là `null` và không có cảnh báo khu vực.
- `400 INCOMPLETE_LOCATION`: chỉ có một trong hai số. `400 INVALID_LOCATION`: ngoài khoảng tọa độ. `400 LOCATION_OUTSIDE_VIETNAM`: ngoài lãnh thổ Việt Nam.
- `scripts/list_default_location_alerts.sql` liệt kê các dòng cũ còn ở điểm mặc định trước đây, không sửa dữ liệu.

*Lưu ý: Toàn bộ nhóm endpoint `/admin/*` kiểm tra quyền `role == "admin"` trong JWT khi `APP_ENV=production` hoặc khi có header `Authorization`. Vai trò hiện tại của tài khoản cũng phải là `admin`: token của quản trị viên đã bị hạ quyền hoặc không còn tài khoản nhận `403 ADMIN_REQUIRED`, kể cả ở `GET /reports` và `GET /disputes`.*

*`POST /admin/users/{phone}/status` nhận `suspended_until` theo ISO 8601, ví dụ `2027-01-31T18:00:00+07:00` hoặc `2027-01-31T11:00:00Z`; thiếu múi giờ thì hiểu là UTC. Sai định dạng trả `400 INVALID_SUSPENDED_UNTIL`, không lưu được trả `503 DATABASE_UNAVAILABLE`; cả hai trường hợp trạng thái cũ giữ nguyên.*

**Một tố cáo nêu nhiều đối tượng:** Tố cáo vẫn được gửi với một đối tượng chính (`entity_type`, `entity_value`) như trước. Quản trị viên xác nhận các đối tượng còn lại lúc duyệt.

- `GET /reports` thêm `suggested_entities` (SĐT, STK, link và mạng xã hội máy chủ tách từ mô tả, không gồm đối tượng chính) và `related_entities` (đối tượng đã xác nhận ngoài đối tượng chính). Cả hai là danh sách `{ "entity_type", "entity_value" }`. Gợi ý chưa có tác dụng gì cho tới khi được xác nhận.
- `POST /admin/reports/{report_id}/moderate` nhận thêm `confirmed_entities` (tùy chọn, tối đa 20):

```json
{
  "decision": "APPROVED",
  "reviewer_note": "Đã đối chiếu biên lai",
  "confirmed_entities": [
    { "entity_type": "phone_number", "entity_value": "0900000511" },
    { "entity_type": "bank_account", "entity_value": "190000000511" }
  ]
}
```

- Danh sách phải có đối tượng chính, thiếu thì trả `400 MAIN_ENTITY_REQUIRED`. Không gửi `confirmed_entities` thì chỉ đối tượng chính bị báo; nếu tố cáo từng được duyệt với danh sách khác thì giữ danh sách đó. Gửi danh sách mới thì thay danh sách cũ.
- Mọi đối tượng đã xác nhận đều tra ra `CRITICAL`, kể cả khi Neo4j ngắt. `data` trả thêm `confirmed_entities`.
- Số trong danh bạ chính thức và tên miền chính thức không được gợi ý, và không xác nhận được: `400 OFFICIAL_ENTITY`.
- Dịch vụ rút gọn link dùng chung (`bit.ly`, `tinyurl.com`...) không được gợi ý và không xác nhận được: `400 SHARED_DOMAIN`. Gắn nhãn cả tên miền sẽ làm mọi link rút gọn bị báo nguy hiểm.
- Chấp nhận khiếu nại gỡ tố cáo đó. Mỗi đối tượng của tố cáo chỉ hết bị báo khi không còn tố cáo đã duyệt nào khác nêu nó.
- Cơ sở dữ liệu chưa chạy `backend/init-db/03-report-entities.sql` thì duyệt một đối tượng vẫn như cũ, còn duyệt nhiều đối tượng trả `503 RELATED_ENTITIES_NOT_READY` và không đổi gì.
- Người tố cáo được lưu dạng mã HMAC-SHA256 với khóa của máy chủ, không trả ra ở bất kỳ API nào.

*Các endpoint `/admin/users` (danh sách), `/admin/users/{user_id}/phone`, `/admin/disputes/{dispute_id}/documents` và `/admin/reports/{report_id}/receipt-check` luôn cần token quản trị: thiếu token trả `401`, token không phải quản trị trả `403`, kể cả khi chạy trên máy phát triển.*

#### Gửi và theo dõi khiếu nại

`POST /disputes/submit` nhận `multipart/form-data`:

| Trường | Bắt buộc | Ghi chú |
| :--- | :---: | :--- |
| `report_id`, `applicant_name`, `applicant_phone`, `citizen_id`, `reason` | Có | Số CCCD chỉ dùng để băm, không lưu dạng rõ |
| `citizen_id_front`, `citizen_id_back` | Có | Ảnh JPG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB, kiểm theo nội dung tệp |
| `bank_confirmation` | Không | Ảnh giấy xác nhận của ngân hàng, cùng giới hạn |

- Có token thì hồ sơ gắn với tài khoản đó và xem lại được ở `/disputes/mine`. Không có token vẫn gửi được, theo dõi bằng `/disputes/track` với `{"dispute_id", "applicant_phone"}`.
- `data` trả về: `dispute_id`, `report_id`, `applicant_name`, `applicant_phone`, `reason`, `status` (`PROCESSING`, `ACCEPTED`, `REJECTED`), `deadline_at`, `is_overdue`, `resolution_note`, `created_at`, `resolved_at`, `documents` (các ảnh đang lưu: `front`, `back`, `bank`), `sync_status`, `auto_verification`. `/disputes/mine` và `/disputes/{dispute_id}` trả cùng các trường này, trừ hai trường cuối.
- `/disputes/track` chỉ trả `dispute_id`, `status`, `deadline_at`, `is_overdue`, `resolution_note`, `created_at`, `resolved_at`. Sai mã và sai số điện thoại cùng trả `404 DISPUTE_NOT_FOUND`.
- `GET /disputes` (quản trị) có thêm `is_overdue` và `overdue_hours` (số giờ trễ, tính theo giờ đồng hồ).
- Hạn xử lý đếm 48 giờ của các ngày thứ Hai đến thứ Sáu theo giờ Việt Nam.

| Mã lỗi | HTTP | Khi nào |
| :--- | :---: | :--- |
| `DISPUTE_DOCUMENTS_REQUIRED` | 400 | Thiếu ảnh CCCD; `missing` ghi `front`, `back`. Yêu cầu JSON của app chưa có chỗ chọn ảnh cũng nhận lỗi này, `message` hiện thẳng cho người dùng được |
| `INVALID_IMAGE` | 400 | Tệp không phải ảnh JPG, PNG, WebP hoặc không đọc được |
| `IMAGE_TOO_LARGE` | 413 | Ảnh lớn hơn 5 MB |
| `INVALID_DISPUTE` | 422 | Một ô chưa đúng; `field` là tên ô |
| `DOCUMENT_UPLOAD_FAILED` | 503 | Chưa lưu được ảnh. Không có hồ sơ nào được tạo, gửi lại được |
| `DISPUTE_AUTH_REQUIRED` / `DISPUTE_IDENTITY_MISMATCH` | 401 / 403 | Xem hồ sơ khi chưa đăng nhập / hồ sơ của tài khoản khác |

**Kho ảnh giấy tờ (người quản lý máy chủ phải làm một lần):** vào Supabase, mục Storage, tạo bucket tên `dispute-documents` và tắt "Public bucket". Muốn dùng tên khác thì đặt biến môi trường `SUPABASE_KYC_BUCKET`. Chưa có bucket, hoặc bucket đang công khai, thì `/disputes/submit` trả `503 DOCUMENT_UPLOAD_FAILED`.

- Ảnh được vẽ lại thành JPEG trước khi lưu nên không còn vị trí chụp và thông tin máy ảnh.
- `GET /admin/disputes/{dispute_id}/documents` trả `documents` (`kind`, `url`) và `expires_in` là `600` giây. Mỗi lần mở ghi một dòng nhật ký `VIEW_DISPUTE_DOCUMENTS`.
- Ảnh bị xóa sau `KYC_RETENTION_DAYS` ngày (mặc định 30) kể từ lúc hồ sơ có kết luận.
- Máy phát triển không cấu hình Supabase giữ ảnh trong bộ nhớ, mất khi tắt máy chủ.

#### Đối chiếu biên lai

`GET` trả kết quả đã lưu, `POST` đọc ảnh nếu chưa có kết quả (`?again=true` để đọc lại). `data` gồm `checked`, `saved`, `result`, `reported_account`, `receipt_account` (chữ số bị che là `*`), `partial`, `checked_at`.

| `result` | Ý nghĩa |
| :--- | :--- |
| `match` | Số trên biên lai trùng số bị tố cáo; `partial` là `true` khi biên lai che bớt chữ số |
| `mismatch` | Hai số khác nhau |
| `unreadable` | Chưa đọc được số tài khoản. `saved` là `false` khi dịch vụ đọc ảnh đang bận, gọi lại sau được |
| `not_applicable` | Đối tượng bị tố cáo không phải số tài khoản |

Kết quả chỉ để tham khảo, không đổi trạng thái tố cáo. Cần chạy `backend/init-db/04-disputes-admin.sql` trước; chưa chạy thì trả `503 DATABASE_UPDATE_REQUIRED`, các chức năng khác không bị ảnh hưởng.

#### Người dùng, nhật ký và ngân hàng

- `GET /admin/users` trả `items`, `total`, `page`, `page_size`. Mỗi người có `user_id`, `full_name`, `phone_masked`, `role`, `status` (khóa tạm đã hết hạn tính là `active`), `suspended_until`, `created_at`, `is_me`. Tìm tên có dấu hay không dấu đều được.
- Quản trị viên tự khóa mình nhận `400 CANNOT_LOCK_SELF`.
- `GET /admin/audit-logs`: `actor_id` là tài khoản trong token (`system` là việc máy chủ tự làm), kèm `actor_name`, `actor_phone_masked`, `old_values`, `new_values`. Dãy số dài chỉ còn ba chữ số cuối. Không có API sửa hay xóa nhật ký.
- `logo_url` của ngân hàng chỉ nhận `https://`; bỏ trường này thì giữ logo cũ, chuỗi rỗng thì xóa.
- `account_no_regex` bắt đầu bằng `^`, kết thúc bằng `$`, chỉ gồm chữ, số, `[0-9]`, `\d` và số lần lặp, ví dụ `^[0-9]{8,16}$` hoặc `^(?:[0-9]{10}|[0-9]{13})$`. Mẫu khác trả `400 INVALID_BANK_CONFIG`.
- `POST /verify/post` có thêm trường tùy chọn `recognized_banks` (`account`, `bank_name`, `logo_url`) cho số tài khoản viết gần tên một ngân hàng đang hoạt động. `POST /verify/vietqr` và `/verify/qr-image` có thêm `bank_logo_url`.

**Phân loại mã QR (`POST /verify/qr` và trường mới tùy chọn ở `POST /verify/qr-image`):**
- `POST /verify/qr` nhận JSON `{"qr_payload": "...", "user_id": null, "channel": "API"}` và trả `data` gồm `qr_kind`, `group_invite_platform`, `group_invite_warning`, `kind_message`, `raw_payload`, `vietqr`, `url_verification`, `text_verification`.
- `qr_kind` có 5 giá trị: `vietqr` (EMVCo Napas hoặc URL `img.vietqr.io`/`vietqr.io`), `group_invite` (`zalo.me/g/`, `t.me/+`, `t.me/joinchat/`, `telegram.me/+`, `telegram.me/joinchat/`, `m.me/j/`), `link` (`http(s)://` hoặc tên miền trần có TLD chữ >= 2 ký tự), `unsupported` (chuỗi > 2000 ký tự hoặc bắt đầu bằng `WIFI:`, `BEGIN:VCARD`, `BEGIN:VEVENT`, `SMSTO:`, `SMS:`, `MATMSG:`, `MAILTO:`, `TEL:`, `GEO:`), và `text` (phần còn lại).
- `POST /verify/qr-image` giữ nguyên mọi trường cũ và bổ sung `qr_kind`, `group_invite_platform`, `group_invite_warning`, `kind_message`. Máy chủ không tự động mở bất kỳ đường dẫn nào trong mã QR (kể cả link rút gọn).

**Kiểm tra ảnh không cần kèm chữ (`POST /verify/image`):**
- Nhận `multipart/form-data`: `image` (bắt buộc, PNG/JPEG/WEBP/BMP/GIF tối đa 5 MB), các trường form tùy chọn `content` (chữ người dùng sửa lại từ kết quả OCR để kiểm lại), `protection_mode` (`STRICT` mặc định hoặc `RELAXED`), `user_id`, `channel` (`WEB`).
- Trả các trường cấp cao (`entity_type`, `entity_value`, `credit_score`, `risk_level`, `trigger_sos`, `graph_depth`, `message`, `detected_patterns`, `detected_tactics`, `extracted_entities`, `what_if_scenarios`, `penalties`, `score_explanation`, `graph_path`, `graph_note`, `is_whitelisted`) kèm `ocr_text`, `edited_content`, `unreadable`, `image_match` (`is_duplicate`, `similarity_percent`, `min_hamming_distance`, `matched_report_id`, `phash`), `qr`, `verification`.
- Nếu ảnh không đọc được chữ, không có mã QR và không trùng kho ảnh lừa đảo: trả HTTP `200` với `unreadable: true`, `risk_level: "UNVERIFIED"`, `credit_score: 50.0`, `trigger_sos: false` (không kết luận là an toàn).
- Nếu `image_match.is_duplicate` là `true`: luôn nâng `risk_level: "CRITICAL"`, `trigger_sos: true`, hạ `credit_score <= min(score, 100 - image_penalty)` (tối đa `24.9` khi `image_penalty >= 75`) và nêu rõ độ giống trong `detected_patterns`/`message`.

**Đồng bộ Neo4j khi mất kết nối:** Nếu máy chủ có cấu hình `NEO4J_URI` nhưng không nối được, duyệt báo cáo và chấp nhận khiếu nại vẫn được lưu, `sync_status` trả `FAILED` và cảnh báo vẫn đổi theo dữ liệu PostgreSQL. Yêu cầu đầu tiên sau 30 giây sẽ thử nối lại, không cần khởi động lại máy chủ.

- `POST /admin/outbox/retry`: đồng bộ lại các báo cáo đã duyệt và khiếu nại đã chấp nhận còn `FAILED` hoặc `PENDING`.
- `POST /admin/outbox/retry?force_all=true`: đồng bộ bù toàn bộ báo cáo đã duyệt và khiếu nại đã chấp nhận, kể cả bản ghi đang ghi `SYNCED`. Báo cáo ghi theo lô 100, chạy lại nhiều lần không tạo thêm nút hay cạnh.
- `data` gồm `retried_count` (số bản ghi đã thử), `synced_count`, `failed_count` và `items` (`id` là mã báo cáo, `type` là `REPORT_APPROVAL` hoặc `DISPUTE_ACCEPTED`, `sync_status`). `success` là `false` khi `failed_count > 0`. Mỗi lần gọi ghi một dòng nhật ký `RETRY_OUTBOX`.

**Trang chính thức và tên miền lừa đảo** (cần chạy `backend/init-db/07-domains.sql`):

- `GET /admin/official-domains` trả mảng `{domain, note, is_active, built_in, updated_at}`, gồm danh sách có sẵn trong mã (`built_in: true`) và tên miền quản trị viên thêm.
- `POST /admin/official-domains` nhận `{domain, note}`, dán cả link cũng được. `PUT /admin/official-domains/{domain}` nhận `{is_active, note}`, `note` bỏ trống thì giữ ghi chú cũ. Thay đổi có tác dụng trên mọi máy chủ trong vòng 1 phút và áp dụng cho cả tên miền con.
- Lỗi: `400 INVALID_DOMAIN`; `400 SHARED_DOMAIN` khi tên miền nhiều người dùng chung như `com.vn`, `bit.ly`, `vercel.app`; `409 DOMAIN_EXISTS`; `409 DOMAIN_REPORTED` khi tên miền đang bị cảnh báo lừa đảo; `404 DOMAIN_NOT_FOUND`.
- Mất cơ sở dữ liệu thì việc chấm link dùng danh sách đọc được lần cuối, máy chủ vừa khởi động thì dùng danh sách có sẵn trong mã.
- `GET /admin/malicious-domains?keyword=&live_status=&limit=50&offset=0` trả `{items, total}`. Mỗi mục có `domain`, `threat_type`, `target_brand`, `live_status` (`ALIVE`, `DEAD` hoặc `UNKNOWN`), `last_checked_at` và `created_at`.
- `POST /admin/malicious-domains/check` nhận `{limit}` từ 1 đến 20, trả mảng `{domain, live_status}`. Việc kiểm chỉ đọc tiêu đề phản hồi và không nối tới địa chỉ nằm ngoài Internet công cộng. Tên miền `DEAD` vẫn bị cảnh báo như cũ.
- Lịch tự kiểm hằng ngày mặc định tắt. Bật bằng cách đặt biến `DOMAIN_CHECK_ENABLED` là `true` trong phần Variables của GitHub Actions.

---

### 2.6. Giám sát Trạng thái Dịch vụ

- `GET /health`: Kiểm tra trạng thái sống của máy chủ ứng dụng.
- `GET /keepalive`: Kiểm tra nhanh cho tác vụ giữ thức định kỳ; truyền `?db=true` để kiểm tra đồng thời kết nối Supabase PostgreSQL và Neo4j AuraDB. PostgreSQL không trả lời trong khoảng 8 giây thì `postgres` là `error`.
