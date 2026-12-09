# SMARTGUARD — KẾ HOẠCH TRIỂN KHAI CHI TIẾT 2 TUẦN (07/12 – 21/12/2026)

> **Dự án:** SmartGuard — Hệ thống kiểm chứng & cảnh báo lừa đảo trực tuyến  
> **Nhóm thực hiện:** Nhóm 03 — Lớp 24_31 (FIT, HCMUS)  
> **Kiến trúc:** FastAPI (Backend) • Android Kotlin (Mobile) • Next.js 14 (Web) • Neo4j & PostgreSQL (DB)  
> **Mốc nền tảng hiện tại (`07/12/2026`):** Nhánh `main` đã hợp nhất đầy đủ Spec (`docs/`), CI/CD (`.github/`), Database DDL (`01-init.sql`), toàn bộ cụm Backend API (`auth`, `verify`, `graph`, `reports`, `sos` — **35/35 Unit Tests PASSED**). `web/` mới có `package.json`, `mobile/` mới có `README.md`.

---

## 0. Ma trận sở hữu & Quy tắc chống xung đột (Zero-Conflict Rules)

Để 4 thành viên code song song không bị ghi đè code hay xung đột Git (Merge Conflict), **bắt buộc tuân thủ ranh giới thư mục**:

| Thành viên | MSSV | Vai trò | Thư mục sở hữu độc quyền | Nhánh Git làm việc |
| :--- | :--- | :--- | :--- | :--- |
| **Đặng Quang Tiến** | `24120149` | Lead Backend Engineer | `backend/app/` | `feature/backend-*` |
| **Trương Bảo Nguyên** | `24120397` | Frontend Web Engineer | `web/` | `feature/web-*` |
| **Hoàng Khang** | `24120334` | Mobile Android Engineer | `mobile/` | `feature/mobile-*` |
| **Sỉn Thăng Quyền** | `24120425` | DevOps & QA Engineer | `scripts/`, `backend/tests/`, `.github/`, `docker-compose.yml` | `feature/qa-*` |

**Quy tắc bắt buộc:**
1. **Không sửa chéo thư mục của người khác.** Nếu cần chỉnh dữ liệu đầu vào/ra của API, báo lên nhóm và chỉ `24120149` cập nhật `docs/API_CONTRACT.md` trước khi code.
2. **Không push thẳng lên `main`.** Luôn `git checkout main && git pull origin main`, tách nhánh `feature/...`, mở Pull Request (PR) và đợi CI `test-and-lint` xanh + 1 người duyệt mới merge.
3. **Chạy kiểm thử trước khi đẩy code:** Backend/QA chạy `python -m pytest backend/tests/ -v`; Web chạy `npm run build`; Mobile build không lỗi Gradle.

---

## GIAI ĐOẠN 1: KHỞI TẠO HẠ TẦNG, KHUNG DỰ ÁN & CHỐT CỔNG KẾT NỐI (`07/12 – 09/12`)

*Mục tiêu giai đoạn: Dựng xong môi trường DB Docker, khởi tạo xong khung code Web (`web/`) và Mobile (`mobile/`), vá lỗi lệch contract ở Backend và công bố link API/Swagger để 2 đầu Frontend làm việc độc lập.*

### 1.1. Đặng Quang Tiến (`24120149`) — Lead Backend Engineer

#### Việc 1.1.1: Chuẩn hóa API `POST /verify/image-phash` theo `API_CONTRACT.md` ✅ `[ĐÃ XONG]`
* **Deadline:** **`08/12`**
* **Nội dung công việc:** Hiện tại `backend/app/api/v1/endpoints/verification.py` đang nhận JSON `{"phash": "..."}` trong khi `docs/API_CONTRACT.md` quy định nhận file ảnh (`multipart/form-data`). Cần cập nhật `VisionService` để tính mã băm pHash 64-bit trực tiếp từ bytes ảnh tải lên bằng `Pillow` + `imagehash`, đồng thời giữ tương thích ngược cho unit test cũ (hoặc hỗ trợ cả upload file ảnh `image: UploadFile = File(...)`).
* **Đầu vào (Input):**
  * File `backend/app/services/vision_service.py`, `backend/app/api/v1/endpoints/verification.py`.
  * Mục `POST /verify/image-phash` trong `docs/API_CONTRACT.md`.
* **Đầu ra (Output):**
  * Hàm tính pHash từ `bytes` ảnh trong `VisionService`.
  * Endpoint `POST /api/v1/verify/image-phash` nhận file JPEG/PNG qua `multipart/form-data`, trả JSON đúng format contract (`calculated_phash`, `is_duplicate_scam_image`, `min_hamming_distance`, `matched_report_id`, `matched_image_url`).
* **Yêu cầu kỹ thuật:** Không làm hỏng các test `test_vision.py` và `test_api.py`; từ chối file không phải ảnh hoặc file rỗng với HTTP 400.

#### Việc 1.1.2: Dựng lớp kết nối DB thật (PostgreSQL Async + Neo4j Driver) & Public Dev Server 🟡 `[ĐÃ XONG CODE — CÒN PUBLIC LINK CHO TEAM]`
* **Deadline:** **`09/12`**
* **Nội dung công việc:** Tạo `backend/app/core/database.py` quản lý `AsyncSession` (SQLAlchemy + `asyncpg`) và `GraphDatabase.driver` (Neo4j). Truyền `neo4j_driver` vào `GraphService` trong `verification.py`. Đóng gói chạy thử FastAPI và mở URL công khai (Render/Railway hoặc Ngrok/Local tunnel kèm hướng dẫn chạy local) cho Web và Mobile trỏ tới.
* **Đầu vào (Input):**
  * Cấu hình biến môi trường trong `backend/app/core/config.py` và `.env.example`.
  * Lược đồ 19 bảng trong `backend/init-db/01-init.sql` (khớp `PA03_DESIGN.md`).
* **Đầu ra (Output):**
  * File `backend/app/core/database.py`.
  * Link Swagger `/docs` hoạt động được (kèm file/tin nhắn thông báo `BASE_URL` cho Nguyên và Khang).
* **Yêu cầu kỹ thuật:** Nếu Neo4j hoặc Postgres chưa bật (như khi chạy CI GitHub Actions), `GraphService` và `auth` phải **tự động fallback về In-Memory Mock**, tuyệt đối không được văng lỗi sập server hay làm fail pytest.

---

### 1.2. Trương Bảo Nguyên (`24120397`) — Frontend Web Engineer

#### Việc 1.2.1: Khởi tạo cấu trúc Next.js 14 App Router, Tailwind CSS & Layout chính
* **Deadline:** **`08/12`**
* **Nội dung công việc:** Cài đặt các package có sẵn trong `web/package.json` (`next`, `react`, `axios`, `cytoscape`, `lucide-react`, `tailwindcss`). Dựng cấu trúc thư mục `web/src/app/`, cấu hình Tailwind (`tailwind.config.ts`), thanh điều hướng (Navbar/Sidebar) chuyển qua lại giữa 3 trang: Trang chủ/Thẩm định (`/verify`), Đồ thị mạng lưới (`/graph`), Tố cáo (`/reports`), và Đăng nhập (`/login`).
* **Đầu vào (Input):**
  * File `web/package.json`.
  * Thiết kế giao diện tham khảo `docs/img/wf_web.png` và `docs/img/wf_admin.png`.
* **Đầu ra (Output):**
  * Thư mục `web/src/` chạy được lệnh `npm run dev` trên `http://localhost:3000` và `npm run build` không lỗi TypeScript.
* **Yêu cầu kỹ thuật:** Giao diện responsive cơ bản (Desktop + Tablet), có biến môi trường `NEXT_PUBLIC_API_URL` trong `web/.env.local.example`.

#### Việc 1.2.2: Tạo tầng API Client & Bộ Mock JSON chuẩn `API_CONTRACT.md`
* **Deadline:** **`09/12`**
* **Nội dung công việc:** Tạo `web/src/lib/api.ts` (Axios instance tự động gắn `Authorization: Bearer <token>` từ `localStorage`) và `web/src/lib/mockData.ts` chứa dữ liệu mẫu cho Login, Verify Post, Graph Tree để tự làm giao diện ở Giai đoạn 2 mà không phải chờ Backend xong hết API.
* **Đầu vào (Input):** Toàn bộ cấu trúc JSON Request/Response trong `docs/API_CONTRACT.md`.
* **Đầu ra (Output):** `web/src/lib/api.ts`, `web/src/types/api.ts`, `web/src/lib/mockData.ts`.
* **Yêu cầu kỹ thuật:** Tên field TypeScript (`credit_score`, `risk_level`, `penalty_breakdown`, `what_if_scenarios`, `elements.nodes`, `elements.edges`) phải khớp chính xác 100% với `docs/API_CONTRACT.md`.

---

### 1.3. Hoàng Khang (`24120334`) — Mobile Android Engineer

#### Việc 1.3.1: Khởi tạo Project Android Studio (Kotlin + Jetpack Compose)
* **Deadline:** **`08/12`**
* **Nội dung công việc:** Tạo dự án Android Native trong thư mục `mobile/` sử dụng Kotlin, Jetpack Compose, Material 3, Gradle Kotlin DSL. Cấu hình `MinSDK = 26`, `TargetSDK = 34`. Khai báo các thư viện mạng (`Retrofit 2`, `OkHttp`, `Gson/Kotlinx Serialization`) và Navigation Compose.
* **Đầu vào (Input):**
  * Yêu cầu kiến trúc trong `mobile/README.md`.
  * Thiết kế giao diện tham khảo `docs/img/wf_mobile.png`.
* **Đầu ra (Output):**
  * Bộ khung project Android hoàn chỉnh trong `mobile/` (có `build.gradle.kts`, `AndroidManifest.xml`, `MainActivity.kt`), mở được trong Android Studio và biên dịch thành APK debug không lỗi.
* **Yêu cầu kỹ thuật:** Nếu dùng `http://10.0.2.2:8000` (trên Emulator gọi về localhost máy tính), phải cấu hình `android:usesCleartextTraffic="true"` trong `AndroidManifest.xml` để không bị Android chặn HTTP.

#### Việc 1.3.2: Dựng tầng Network Retrofit & Data Models khớp `API_CONTRACT.md`
* **Deadline:** **`09/12`**
* **Nội dung công việc:** Viết các data class (`VerifyEntityRequest`, `VerifyResponse`, `LoginRequest`, `SosTriggerRequest`) và interface `SmartGuardApiService` bằng Retrofit. Tạo sẵn một `MockRepository` để test màn hình ngay trên máy ảo trước khi ghép Backend thật.
* **Đầu vào (Input):** `docs/API_CONTRACT.md` (mục 2.1, 2.2, 2.4).
* **Đầu ra (Output):** Package `data/remote/` và `data/model/` trong `mobile/app/src/main/java/...`.
* **Yêu cầu kỹ thuật:** Thiết lập timeout cho cuộc gọi Fast-Path (`CallScreeningService`) ngắn (Read/Connect Timeout `<= 1500ms`) để tránh treo giao diện cuộc gọi đến.

---

### 1.4. Sỉn Thăng Quyền (`24120425`) — DevOps & QA Engineer

#### Việc 1.4.1: Kiểm thử thực tế Docker Compose & Vá lỗi khởi động Container
* **Deadline:** **`08/12`**
* **Nội dung công việc:** Chạy thử `docker compose up -d` trên máy thật. Kiểm tra PostgreSQL đã chạy thành công toàn bộ 17 bảng trong `backend/init-db/01-init.sql` chưa, Neo4j APOC plugin có lên không, và sửa lỗi `command: uvicorn app.main:app` trong `docker-compose.yml` (kiểm tra đường dẫn module Python trong container Docker có khớp `backend/Dockerfile` không). Bổ sung service `redis` nếu cần.
* **Đầu vào (Input):** `docker-compose.yml`, `backend/Dockerfile`, `backend/init-db/01-init.sql`.
* **Đầu ra (Output):** File `docker-compose.yml` chạy thông suốt cả 3 container (`antiscam_postgres`, `antiscam_neo4j`, `antiscam_backend`) ở trạng thái `healthy` / `Up`.
* **Yêu cầu kỹ thuật:** Tài khoản đăng nhập Postgres (`localhost:5432`) và Neo4j Browser (`http://localhost:7474`) hoạt động bình thường với thông tin mặc định trong `.env.example`.

#### Việc 1.4.2: Mở rộng Bộ dữ liệu mẫu (`scripts/seed_data.py`)
* **Deadline:** **`09/12`**
* **Nội dung công việc:** Viết bổ sung vào `scripts/seed_data.py` để nạp đủ dữ liệu giả lập (không phải đi cào mạng) phục vụ demo: ít nhất **20 SĐT lừa đảo**, **20 STK ngân hàng**, **5 tài khoản MXH ảo**, **10 vụ báo cáo (`ScamReport`)** chia thành **3 cụm đường dây rõ ràng** (cọc phòng trọ, tuyển CTV, giả công an) và **5 mã băm pHash mẫu**. Ngoài Neo4j, nạp luôn 2 tài khoản User/Guardian mẫu vào PostgreSQL.
* **Đầu vào (Input):** `scripts/seed_data.py`, cấu trúc bảng `backend/init-db/01-init.sql`.
* **Đầu ra (Output):** Script `scripts/seed_data.py` chạy lại nhiều lần không lỗi trùng khóa (Idempotent - dùng `MERGE` trong Neo4j và `ON CONFLICT DO NOTHING` trong Postgres).
* **Yêu cầu kỹ thuật:** Phải có sẵn ít nhất 1 chuỗi liên kết 2–3 bước (SĐT A -> dùng chung thiết bị/liên hệ -> SĐT B -> STK C -> ScamReport) để Web vẽ ra đồ thị Cytoscape đẹp mắt.

---

## GIAI ĐOẠN 2: PHÁT TRIỂN TÍNH NĂNG SONG SONG (`10/12 – 14/12`)

*Mục tiêu giai đoạn: Backend hoàn tất toàn bộ 100% API theo hợp đồng; Web và Mobile hoàn thiện xong giao diện + luồng nghiệp vụ chạy mượt với dữ liệu mẫu/API cục bộ.*

### 2.1. Đặng Quang Tiến (`24120149`) — Lead Backend Engineer

#### Việc 2.1.1: Hiện thực cụm API Đồ thị & Báo cáo (`/graph/entity-tree`, `/reports/submit`) ✅ `[ĐÃ XONG]`
* **Deadline:** **`12/12`**
* **Nội dung công việc:**
  1. Tạo `backend/app/api/v1/endpoints/graph.py`: API `GET /api/v1/graph/entity-tree?entity_value=...&max_depth=3`. Truy vấn Neo4j (hoặc trả cấu trúc đồ thị mẫu fallback khi không có Neo4j) về đúng format `elements: { nodes: [...], edges: [...] }` cho Cytoscape.js.
  2. Tạo `backend/app/api/v1/endpoints/reports.py`: API `POST /api/v1/reports/submit` nhận `multipart/form-data` (gồm `entity_type`, `entity_value`, `incident_type`, `description`, `evidence_image`), tính pHash ảnh biên lai và lưu báo cáo trạng thái `PENDING_VERIFICATION` vào PostgreSQL (hoặc in-memory store).
* **Đầu vào (Input):** `docs/API_CONTRACT.md` (mục 2.3 và 2.5), `GraphService`.
* **Đầu ra (Output):** 2 file router mới đăng ký vào `backend/app/main.py`, xuất hiện đầy đủ trên `/docs`.
* **Yêu cầu kỹ thuật:** API `/graph/entity-tree` phải gán màu/thuộc tính `type` (`BankAccount`, `PhoneNumber`, `ScamReport`) và `is_violation` đúng để Web tô màu node.

#### Việc 2.1.2: Hiện thực cụm API SOS & Cảnh báo khu vực (`/sos/*`, `/alerts/nearby`) + Nâng cấp AI NLP ✅ `[ĐÃ XONG]`
* **Deadline:** **`14/12`**
* **Nội dung công việc:**
  1. Tạo `backend/app/api/v1/endpoints/sos.py`: Hiện thực `POST /api/v1/sos/link-guardian`, `POST /api/v1/sos/trigger` (lưu lịch sử SOS và ghi log/gửi FCM nếu có cấu hình Firebase), và `GET /api/v1/alerts/nearby?lat=...&lng=...&radius_km=3`.
  2. Mở rộng `NLPService`: Bổ sung tùy chọn gọi Gemini API (`GEMINI_API_KEY` trong `config.py`) để phân tích các câu lừa đảo biến thể khó (như giả danh shipper, người thân), tự động fallback về Regex nếu không có key hoặc timeout > 2s.
* **Đầu vào (Input):** `docs/API_CONTRACT.md` (mục 2.4), `backend/app/services/nlp_service.py`.
* **Đầu ra (Output):** File `backend/app/api/v1/endpoints/sos.py`, `NLPService` có chế độ hybrid (Regex + Gemini fallback).
* **Yêu cầu kỹ thuật:** Thời gian phản hồi của `POST /verify/entity` (Fast-Path) bắt buộc `< 100ms` (không được gọi Gemini API ở Fast-Path).

---

### 2.2. Trương Bảo Nguyên (`24120397`) — Frontend Web Engineer

#### Việc 2.2.1: Xây dựng Trang Đăng nhập (`/login`) & Trang Thẩm định đa kênh (`/verify`)
* **Deadline:** **`12/12`**
* **Nội dung công việc:**
  * `/login` & `/register`: Form đăng nhập bằng SĐT + Mật khẩu, lưu JWT token.
  * `/verify`: Giao diện 2 cột gồm Form nhập liệu (dán văn bản tin nhắn/bài đăng, nhập SĐT/STK, nhập hoặc upload chuỗi VietQR, upload ảnh phòng trọ) và Bảng kết quả hiển thị: **Đồng hồ Điểm tín nhiệm (0–100)** đổi màu theo `risk_level` (`SAFE` xanh, `CAUTION` vàng, `HIGH_RISK` cam, `CRITICAL` đỏ), **Biểu đồ phân rã 4 điểm phạt** (`graph`, `payment`, `psychology`, `image`), và **Danh sách Kịch bản What-If** cảnh báo từng bước.
* **Đầu vào (Input):** `docs/img/wf_web.png`, `web/src/lib/mockData.ts`.
* **Đầu ra (Output):** Các trang `web/src/app/login/page.tsx` và `web/src/app/verify/page.tsx` chạy hoàn chỉnh với mock data.
* **Yêu cầu kỹ thuật:** Có nút "Nạp kịch bản mẫu" (1 click điền sẵn tin nhắn lừa cọc phòng trọ) để phục vụ trình diễn demo nhanh.

#### Việc 2.2.2: Xây dựng Canvas Đồ thị Tri thức (`/graph`) & Trang Tố cáo (`/reports`)
* **Deadline:** **`14/12`**
* **Nội dung công việc:**
  * `/graph`: Tích hợp `cytoscape` vẽ mạng lưới thực thể từ JSON `elements.nodes` & `elements.edges`. Tô màu node theo `type` (SĐT: Xanh dương, STK: Vàng/Cam, Báo cáo lừa đảo: Đỏ). Bắt sự kiện click vào từng node để mở panel bên phải xem thông tin chi tiết & khoảng cách hop. Có ô tìm kiếm theo SĐT/STK.
  * `/reports`: Form gửi tố cáo (`POST /reports/submit`) kèm upload ảnh biên lai chuyển khoản và danh sách cảnh báo khu vực (`/alerts/nearby`).
* **Đầu vào (Input):** Thư viện `cytoscape`, `docs/API_CONTRACT.md` (mục 2.3, 2.5).
* **Đầu ra (Output):** `web/src/app/graph/page.tsx` và `web/src/app/reports/page.tsx`.
* **Yêu cầu kỹ thuật:** Đồ thị tự động căn giữa (`fit`), có nút phóng to/thu nhỏ và hiển thị rõ nhãn quan hệ (`USED_TO_RECEIVE`, `REPORTED_AGAINST`) trên cạnh nối.

---

### 2.3. Hoàng Khang (`24120334`) — Mobile Android Engineer

#### Việc 2.3.1: Xây dựng Màn hình Đăng nhập, Tra cứu nhanh & Quét/Kiểm tra QR
* **Deadline:** **`12/12`**
* **Nội dung công việc:**
  * Màn hình `LoginScreen` + lưu token vào `SharedPreferences`/`DataStore`.
  * Màn hình `HomeScreen`: Thanh tìm kiếm tra cứu nhanh SĐT / STK ngân hàng (`POST /verify/entity`), hiển thị thẻ kết quả màu sắc trực quan (An toàn / Nguy hiểm kèm điểm tín nhiệm và lý do).
  * Màn hình/Tính năng `VietQRCheckScreen`: Nhập hoặc quét chuỗi mã QR (`POST /verify/vietqr`) để kiểm tra tên ngân hàng, STK, số tiền và cảnh báo nếu STK nằm trong danh sách đen.
* **Đầu vào (Input):** `docs/img/wf_mobile.png`, `SmartGuardApiService`.
* **Đầu ra (Output):** Các màn hình Compose hoạt động mượt mà trên máy ảo Android/điện thoại thật.
* **Yêu cầu kỹ thuật:** UI chữ to, tương phản cao (hướng đến đối tượng sinh viên & người cao tuổi).

#### Việc 2.3.2: Hiện thực `CallScreeningService`, `NotificationListenerService` & Kích hoạt SOS
* **Deadline:** **`14/12`**
* **Nội dung công việc:**
  * Hiện thực `SmartGuardCallScreeningService` kế thừa `CallScreeningService`: khi có cuộc gọi đến từ số ngoài danh bạ, trích xuất số điện thoại gọi `POST /verify/entity`. Nếu `risk_level == "CRITICAL"`, chặn cuộc gọi hoặc hiện thông báo cảnh báo khẩn cấp ngay lập tức.
  * Hiện thực nút **"Phát tín hiệu SOS cho người thân"** (và form liên kết SĐT người bảo hộ) gọi `POST /sos/link-guardian` và `POST /sos/trigger`.
  * *(Nếu kịp thời gian)*: Thêm `NotificationListenerService` dùng Regex trích xuất SĐT (`0\d{9}`) hoặc STK (`\d{9,16}`) từ thông báo Zalo/SMS đến để hiện pop-up cảnh báo nhỏ (không lưu nội dung tin nhắn).
* **Đầu vào (Input):** Quyền `BIND_SCREENING_SERVICE` trong `AndroidManifest.xml`, các API mục 2.2 & 2.4 trong `API_CONTRACT.md`.
* **Đầu ra (Output):** Service chạy ngầm ổn định, test giả lập cuộc gọi đến trên Android Emulator (Extended Controls -> Phone) kích hoạt được cảnh báo.
* **Yêu cầu kỹ thuật:** Xử lý xin quyền Runtime Permissions rõ ràng trên giao diện (có nút hướng dẫn người dùng bật Default Caller ID & Spam App).

---

### 2.4. Sỉn Thăng Quyền (`24120425`) — DevOps & QA Engineer

#### Việc 2.4.1: Viết bộ Kiểm thử tự động cho toàn bộ API mới (`backend/tests/`)
* **Deadline:** **`13/12`**
* **Nội dung công việc:** Viết mới các file test pytest: `test_graph_api.py` (test `GET /graph/entity-tree`), `test_reports_api.py` (test upload file ảnh biên lai lên `POST /reports/submit` và `POST /verify/image-phash`), `test_sos_api.py` (test link guardian, trigger SOS, nearby alerts).
* **Đầu vào (Input):** Các router do `24120149` đẩy lên ở việc 2.1.1 và 2.1.2.
* **Đầu ra (Output):** Các file test trong `backend/tests/`, đảm bảo tổng bộ test tăng từ 29 lên **40+ tests PASS 100%**.
* **Yêu cầu kỹ thuật:** Test phải chạy độc lập trên GitHub Actions CI mà không cần bật Docker Neo4j/Postgres bên ngoài.

#### Việc 2.4.2: Chuẩn bị Bộ dữ liệu Demo chuẩn (Golden Test Assets) & Test pHash
* **Deadline:** **`14/12`**
* **Nội dung công việc:** Tạo thư mục `scripts/demo_assets/` (hoặc lưu mẫu ảnh nhẹ) gồm: 3 ảnh phòng trọ mẫu (trong đó có 1 ảnh gốc và 1 ảnh bị cắt/nén lại để chứng minh pHash vẫn bắt được Hamming distance <= 10), 2 ảnh biên lai chuyển khoản giả lập, và 2 chuỗi payload VietQR chuẩn (1 an toàn, 1 trỏ về STK lừa đảo `1029384756`).
* **Đầu vào (Input):** Mã STK/SĐT lừa đảo đã seed trong `scripts/seed_data.py`.
* **Đầu ra (Output):** Bộ test assets + bảng kịch bản nhập liệu (Input -> Expected Output) gửi cho Web & Mobile dùng chung.
* **Yêu cầu kỹ thuật:** Đảm bảo ảnh phòng trọ bị resize/crop nhẹ khi upload lên `/verify/image-phash` phải khớp được với mã pHash đã seed trong kho.

---

## GIAI ĐOẠN 3: GHÉP NỐI END-TO-END, ĐÓNG BĂNG & DIỄN TẬP DEMO (`15/12 – 21/12`)

*Mục tiêu giai đoạn: Cắt bỏ hoàn toàn dữ liệu giả (mock) ở Web & Mobile, kết nối chạy thật xuyên suốt toàn hệ thống và chuẩn bị bàn giao đồ án.*

### 3.1. Cột mốc Ghép nối API thật (`15/12 – 17/12`)
* **Nguyên (`24120397`) & Khang (`24120334`) — Deadline `16/12`:**
  * **Công việc:** Đổi `BASE_URL` sang server Backend thật của Tiến (`http://<IP>:8000/api/v1` hoặc URL deploy), tắt chế độ mock data. Kiểm tra luồng Đăng nhập -> lưu JWT -> gọi các API có `Bearer Token`.
  * **Đầu ra:** Web (`/verify`, `/graph`, `/reports`) và Mobile (Tra cứu, VietQR, SOS) hiển thị dữ liệu lấy trực tiếp từ Neo4j/Postgres.
* **Tiến (`24120149`) — Deadline `17/12`:**
  * **Công việc:** Trực xử lý các lỗi CORS, lỗi lệch tên trường JSON, lỗi `422 Unprocessable Entity` hoặc lỗi chuẩn response `detail` vs `error` khi Web và Mobile gọi thật.
  * **Đầu ra:** Log Backend sạch lỗi `500 Internal Server Error` trong suốt quá trình Web/Mobile thao tác.

### 3.2. Kiểm thử chéo toàn hệ thống & Đóng băng tính năng (`18/12 – 19/12`)
* **Quyền (`24120425`) chủ trì — Deadline `19/12`:**
  * **Công việc:** Chạy kiểm thử toàn trình (End-to-End Test) theo 3 kịch bản thực tế:
    1. *Kịch bản 1 (Mobile Fast-Path):* Giả lập cuộc gọi đến từ số `0987654321` -> Android chặn/báo đỏ -> bấm SOS gửi cảnh báo.
    2. *Kịch bản 2 (Web Deep-Path):* Dán bài đăng cho thuê trọ + ảnh phòng trọ bị chỉnh sửa + mã QR STK `1029384756` -> Web chấm điểm `< 25` (`CRITICAL`), hiện kịch bản What-If và vẽ đồ thị Cytoscape.
    3. *Kịch bản 3 (Báo cáo cộng đồng):* Gửi tố cáo kèm ảnh biên lai qua `POST /reports/submit` -> Kiểm tra dữ liệu ghi nhận thành công.
  * **Đầu ra:** Bảng báo cáo bug cuối cùng (nếu còn) được cả nhóm fix xong trước `23:59 ngày 19/12` (**Feature Freeze** — không thêm code tính năng mới sau mốc này).

### 3.3. Hoàn thiện Tài liệu nộp & Diễn tập Bảo vệ (`20/12 – 21/12`)
* **Cả nhóm cùng thực hiện — Deadline `21/12`:**
  * **Tiến (`24120149`):** Cập nhật ảnh chụp màn hình thật & kết quả test mới nhất vào `README.md` (nếu cần), rà soát nhánh `main` sạch sẽ, tag phiên bản `v1.0.0`.
  * **Quyền (`24120425`):** Đảm bảo CI pipeline trên GitHub xanh 100%, quay sẵn **1 video demo dự phòng** chạy trọn vẹn 3 kịch bản phòng trường hợp mất mạng/lỗi máy khi báo cáo.
  * **Nguyên (`24120397`) & Khang (`24120334`):** Chạy thử demo trực tiếp trên máy thuyết trình (Laptop + Điện thoại/Emulator nối cùng mạng Wi-Fi/URL public), chuẩn bị slide báo cáo cuối kỳ.

---

## TÓM TẮT MỐC DEADLINE QUAN TRỌNG (MILESTONES)

| Ngày (`dd/mm`) | Cột mốc kiểm tra chung (Checkpoint) | Người chịu trách nhiệm chính |
| :---: | :--- | :--- |
| **`08/12`** | Docker DB chạy xanh; Web & Mobile khởi tạo xong project; Backend sửa xong `/verify/image-phash`. | Cả 4 thành viên |
| **`09/12`** | Seed xong dữ liệu mẫu Neo4j/Postgres; Backend mở xong Swagger; Web & Mobile có Mock Client. | Tiến, Quyền |
| **`12/12`** | Backend xong `/graph` & `/reports`; Web xong `/login` & `/verify`; Mobile xong tra cứu & QR. | Tiến, Nguyên, Khang |
| **`14/12`** | Xong toàn bộ API SOS/Alerts, Cytoscape Graph, `CallScreeningService`, 40+ Pytest & Demo Assets. | Cả 4 thành viên |
| **`17/12`** | Ghép nối 100% API thật giữa Web/Mobile và Backend (hết dùng Mock). | Nguyên, Khang, Tiến |
| **`19/12`** | Đóng băng tính năng (Feature Freeze), pass 100% 3 kịch bản End-to-End. | Quyền + Cả nhóm |
| **`21/12`** | Hoàn tất Video dự phòng, Tag `v1.0.0`, sẵn sàng báo cáo/nộp đồ án. | Cả 4 thành viên |
