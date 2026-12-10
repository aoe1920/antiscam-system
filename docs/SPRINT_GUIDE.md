# SMARTGUARD — KẾ HOẠCH PHÂN CÔNG CHI TIẾT GIAI ĐOẠN VỀ ĐÍCH (10/12 – 21/12/2026)

> **Dự án:** SmartGuard — Hệ thống kiểm chứng và cảnh báo lừa đảo trực tuyến bằng đồ thị liên kết thực thể  
> **Nhóm thực hiện:** Nhóm 03 — Lớp 24_31 (FIT, HCMUS)  
> **Máy chủ API Production (Live HTTPS 24/7):** `https://smartguard-backend-api-re89.onrender.com/api/v1`  
> **Tài liệu Swagger UI thử nghiệm trực tiếp:** `https://smartguard-backend-api-re89.onrender.com/docs`

---

## 1. Hiện trạng nền tảng đã hoàn tất (`10/12/2026`)

Nhóm trưởng (**Đặng Quang Tiến — `24120149`**) đã hoàn thành toàn bộ hạ tầng đám mây, cơ sở dữ liệu, lõi Backend AI/Graph và dựng sẵn khung mã nguồn chạy được cho cả Web lẫn Android để 3 thành viên bắt tay vào làm độc lập ngay mà **không cần cài đặt Python, Docker, PostgreSQL hay Neo4j trên máy cá nhân**:

- **Backend API (`backend/`):** Đã triển khai công khai trên Render HTTPS, vượt qua **50/50 ca kiểm thử tự động (`pytest`)** gồm đầy đủ 7 cụm API: `/auth`, `/verify`, `/graph`, `/reports`, `/disputes`, `/sos`, `/admin`.
- **Cơ sở dữ liệu & Dịch vụ Đám mây (Đã kích hoạt 100%):**
  - **Supabase PostgreSQL 16:** Đã khởi tạo đủ **19 bảng chuẩn 3NF**, bật bảo mật RLS và nối kho lưu ảnh biên lai **Supabase Storage (`evidence`)**.
  - **Neo4j AuraDB:** Đã nạp đủ **1.150 nút / 998 cạnh** theo đúng quy mô nghiệm thu `PA04` (truy vấn đường đi ngắn nhất 3 bước đạt `< 140 ms`).
  - **Dịch vụ AI & Bảo mật:** Đã nối 12 khóa xoay vòng **Gemini Flash-Lite**, **Google Safe Browsing API v4** và **Firebase Cloud Messaging HTTP v1** (`smartguard-63673`).
- **Khung Web (`web/`) & Khung Android (`mobile/`):** Đã dựng sẵn cấu trúc code kết nối thẳng tới `https://smartguard-backend-api-re89.onrender.com/api/v1`; thư mục `web/` đã kiểm chứng `npm run build` thành công 100%.

### Tài khoản mẫu có sẵn trên hệ thống để các thành viên đăng nhập test
- **Tài khoản Người dùng thường (`role = "user"`):** SĐT `0912345678` — Mật khẩu: `Password123@`
- **Tài khoản Quản trị viên (`role = "admin"`):** SĐT `0900000001` — Mật khẩu: `Admin123@`
- **Định danh lừa đảo mẫu để test đồ thị & cảnh báo đỏ (`CRITICAL`):** SĐT `0987654321`, SĐT liên kết bậc 2 `0909112233`, STK `1029384756` (VietinBank/MBBank), URL giả mạo `https://vietcombank-verify-login.com`.

---

## 2. Ma trận sở hữu thư mục & Quy tắc làm việc Git (Chống xung đột 100%)

| Thành viên | MSSV | Phân hệ đảm nhận | Thư mục được phép sửa | Nhánh Git làm việc |
| :--- | :---: | :--- | :--- | :--- |
| **Đặng Quang Tiến** | `24120149` | Nhóm trưởng — Backend Core, DB, AI & Cloud | `backend/`, `render.yaml`, `docs/API_CONTRACT.md` | `feature/backend-*` |
| **Hoàng Khang** | `24120334` | Frontend Web Engineer (Next.js 14) | `web/` | `feature/web-*` |
| **Trương Bảo Nguyên** | `24120397` | Mobile Android Engineer (APK & Thiết bị thật) | `mobile/` | `feature/mobile-*` |
| **Sỉn Thăng Quyền** | `24120425` | QA, Dữ liệu Thực tế, Kiểm thử E2E & Demo/Slide | `scripts/`, tư liệu test & báo cáo | `feature/qa-*` |

**Quy tắc bắt buộc:**
1. **Không sửa sang thư mục của thành viên khác** và **tuyệt đối không lưu bất kỳ API Key / mật khẩu nào vào code**.
2. Luôn kéo code mới nhất (`git checkout main && git pull origin main`), tạo nhánh riêng `feature/...`, kiểm tra build sạch rồi mở **Pull Request (PR)** lên `main` để GitHub Actions CI (`test-and-lint`) chạy xanh trước khi gộp.

---

## 3. Phân công chi tiết từng thành viên (Nội dung, Input, Output & Deadline)

---

### 3.1. HOÀNG KHANG (`24120334`) — Phụ trách Giao diện Web Frontend (`web/`)

> **Điểm xuất phát rất thuận lợi:** Trong thư mục `web/` đã có sẵn khung Next.js 14 + Tailwind CSS + Cytoscape.js gồm 3 trang `/` (`src/app/page.tsx`), `/report` (`src/app/report/page.tsx`), `/admin` (`src/app/admin/page.tsx`), dải cảnh báo đòn tâm lý `TacticWarningBanner.tsx`, khung đồ thị `EntityGraphCanvas.tsx` và client `src/lib/api.ts` đã trỏ sẵn về `https://smartguard-backend-api-re89.onrender.com/api/v1`. Khang chỉ cần chạy `cd web && npm install && npm run dev` là web chạy ngay mà không cần bật Backend.

#### Đầu việc FE-1: Xây dựng luồng Đăng nhập / Đăng ký (`/login`) & Phân quyền Menu theo JWT
- **Deadline:** **`13/12/2026`**
- **Đầu vào (Input):**
  - Hợp đồng API mục `2.1` trong `docs/API_CONTRACT.md`: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`.
  - Các tệp `web/src/lib/api.ts` và `web/src/app/layout.tsx`.
- **Nội dung công việc cần làm:**
  1. Tạo trang `web/src/app/login/page.tsx` có chuyển đổi 2 tab **Đăng nhập** (SĐT + mật khẩu) và **Đăng ký** (Họ tên, SĐT, Email, Mật khẩu).
  2. Khi đăng nhập thành công, lưu `access_token` và thông tin `user` (`user_id`, `full_name`, `phone`, `role`) vào `localStorage`.
  3. Cấu hình Axios interceptor trong `web/src/lib/api.ts` tự động đính kèm header `Authorization: Bearer <access_token>` cho mọi request khi người dùng đã đăng nhập, và truyền `user_id` khi gọi kiểm chứng để lưu lịch sử cá nhân.
  4. Cập nhật thanh điều hướng ở `web/src/app/layout.tsx`: hiển thị tên người dùng + nút Đăng xuất; **chỉ hiển thị mục "Quản trị" (`/admin`) khi `user.role === "admin"`** (đúng đặc tả mục 3.4.2 của `PA03_DESIGN.md`), nếu người dùng thường gõ thẳng `/admin` thì điều hướng về `/login`.
- **Đầu ra (Output) & Yêu cầu nghiệm thu:**
  - Trang `/login` hoạt động mượt với tài khoản mẫu (`0912345678` và admin `0900000001`), báo lỗi tiếng Việt rõ ràng khi sai mật khẩu (`401`) hoặc tài khoản bị khóa (`403`).

#### Đầu việc FE-2: Nhúng Bản đồ Cảnh báo 3 km (Leaflet) & Bổ sung Quản lý Ngân hàng / Khóa User trên `/admin`
- **Deadline:** **`16/12/2026`**
- **Đầu vào (Input):**
  - API `GET /api/v1/alerts/nearby?lat=10.762622&lng=106.682333&radius_km=3`.
  - API quản trị: `GET /api/v1/admin/banks`, `POST /api/v1/admin/banks`, `PUT /api/v1/admin/banks/{bin}` và `POST /api/v1/admin/users/{phone}/status`.
  - Trang `web/src/app/page.tsx` và `web/src/app/admin/page.tsx`.
- **Nội dung công việc cần làm:**
  1. Cài thư viện bản đồ mã nguồn mở miễn phí `leaflet` (`react-leaflet` hoặc `leaflet` thuần với nền OpenStreetMap — **không tốn API key**), nhúng bằng `dynamic(..., { ssr: false })` vào khu vực "Cảnh báo lừa đảo khu vực bán kính 3 km" trên `page.tsx`, vẽ vòng tròn bán kính 3 km và các ghim đỏ tại vị trí cảnh báo.
  2. Trên trang `web/src/app/admin/page.tsx`, bổ sung thêm 2 thẻ chức năng còn thiếu:
     - **Quản lý danh mục Ngân hàng Napas:** Hiển thị danh sách ngân hàng (`bin`, `short_name`, `account_no_regex`, `is_active`) và form thêm/cập nhật ngân hàng.
     - **Khóa / Mở khóa tài khoản vi phạm:** Ô nhập SĐT người dùng + chọn trạng thái (`active`, `suspended`, `banned`) + lý do -> gọi `POST /api/v1/admin/users/{phone}/status` và làm mới bảng Nhật ký kiểm toán (`audit_logs`).
  3. Chăm chút lại bố cục responsive trên màn hình điện thoại và laptop, thêm trạng thái loading/thông báo rõ ràng, giữ giao diện nghiêm túc đúng chất công cụ an toàn thông tin (không dùng màu loè loẹt/emoji rác).
- **Đầu ra (Output) & Yêu cầu nghiệm thu:**
  - Bản đồ 3 km hiển thị trực quan không lỗi SSR; trang `/admin` đủ 5 nghiệp vụ quản trị (`FR-5.2` đến `FR-5.6`); chạy `npm run build` không phát sinh bất kỳ lỗi TypeScript nào.

#### Đầu việc FE-3: Triển khai Web lên Vercel & Chốt giao diện Demo
- **Deadline:** **`18/12/2026`**
- **Đầu vào (Input):** Nhánh `main` sau khi đã merge PR của FE-1 và FE-2.
- **Nội dung công việc cần làm:**
  1. Đăng nhập https://vercel.com bằng GitHub, import repo, chọn **Root Directory** là `web`.
  2. Cài biến môi trường `NEXT_PUBLIC_API_URL=https://smartguard-backend-api-re89.onrender.com/api/v1` và bấm Deploy.
  3. Gửi đường link `https://...vercel.app` lên nhóm để Quyền chạy kiểm thử nghiệm thu toàn trình.
- **Đầu ra (Output):** Link Web Production chạy HTTPS ổn định 24/7.

---

### 3.2. TRƯƠNG BẢO NGUYÊN (`24120397`) — Phụ trách Build APK & Kiểm thử Ứng dụng Android (`mobile/`)

> **Điểm xuất phát rất thuận lợi:** Toàn bộ mã nguồn lõi Kotlin trong `mobile/` đã được viết sẵn và trỏ thẳng vào máy chủ thật `https://smartguard-backend-api-re89.onrender.com/api/v1/`, gồm: `SmartGuardCallScreeningService.kt` (lọc cuộc gọi lạ `< 500 ms`, bỏ qua danh bạ, dự phòng ngoại tuyến), `SmartGuardNotificationListenerService.kt` (chỉ bóc tách SĐT/STK/URL từ thông báo Zalo/SMS/Messenger đảm bảo quyền riêng tư), `SmartGuardFcmService.kt` (nhận thông báo SOS) và màn hình Jetpack Compose `MainActivity.kt`.  
> **Lưu ý:** Tiến sẽ gửi riêng cho Nguyên 1 tệp `google-services.json` qua Zalo — Nguyên chép tệp đó vào đúng đường dẫn `mobile/app/google-services.json` trước khi mở Android Studio (tệp này đã chặn trong `.gitignore`, không đẩy lên GitHub).

#### Đầu việc MB-1: Cài đặt môi trường Android Studio, Sinh Gradle Wrapper & Xuất bản `app-debug.apk`
- **Deadline:** **`13/12/2026`**
- **Đầu vào (Input):**
  - Thư mục `mobile/` trong repo và tệp `google-services.json` nhận từ Tiến.
  - Android Studio (JDK 17, Android SDK 34) và 1 điện thoại thật chạy Android 8.0 trở lên (hoặc Android Emulator có Google Play).
- **Nội dung công việc cần làm:**
  1. Mở thư mục `mobile/` bằng Android Studio, đặt `google-services.json` vào `mobile/app/google-services.json` và chạy **Sync Project with Gradle Files**.
  2. Sinh bộ tệp **Gradle Wrapper** chuẩn (`mobile/gradlew`, `mobile/gradlew.bat`, `mobile/gradle/wrapper/*`) để dự án build chuẩn hóa từ dòng lệnh.
  3. Biên dịch ra bản `app-debug.apk`, cài lên điện thoại Android thật, bấm cấp thử 3 quyền trên màn hình chính (**Lọc cuộc gọi**, **Đọc thông báo**, **Đè màn hình**), nhập số `0987654321` bấm **"Tra cứu ngay"** và bấm **"PHÁT SOS"** để xác nhận máy kết nối thông suốt với server Render & Firebase.
- **Đầu ra (Output) & Yêu cầu nghiệm thu:**
  - PR cập nhật Gradle Wrapper (và sửa các lỗi cấu hình Gradle/Manifest nhỏ nếu Android Studio báo), kèm ảnh chụp màn hình ứng dụng chạy thật trên điện thoại trả về `CRITICAL (15.0/100)` cho số `0987654321`.

#### Đầu việc MB-2: Hoàn thiện Biểu ngữ Cảnh báo Đỏ Đè Màn Hình (`SYSTEM_ALERT_WINDOW`) & Quét Mã VietQR Camera
- **Deadline:** **`16/12/2026`**
- **Đầu vào (Input):**
  - `SmartGuardCallScreeningService.kt`, `MainActivity.kt`, thư viện `com.google.mlkit:barcode-scanning:17.2.0` đã khai báo sẵn trong `mobile/app/build.gradle.kts`.
  - API `POST /api/v1/verify/vietqr` và `POST /api/v1/sos/trigger`.
- **Nội dung công việc cần làm:**
  1. Nâng cấp hiển thị cảnh báo đỏ: Khi `SmartGuardCallScreeningService` hoặc `SmartGuardNotificationListenerService` phát hiện thực thể mức `CRITICAL` (hoặc `credit_score < 25`), dùng `WindowManager` (với quyền `SYSTEM_ALERT_WINDOW` đã cấp) hoặc Full-Screen High-Priority Notification hiển thị **Biểu ngữ Cảnh báo Đỏ nổi trực tiếp lên màn hình điện thoại** kèm nút đóng và nút gọi nhanh SOS.
  2. Bổ sung nút **"Quét mã VietQR"** trên `MainActivity.kt`: dùng Camera + ML Kit Barcode Scanning đọc chuỗi QR (`000201...`), gửi lên `POST /api/v1/verify/vietqr` để hiển thị Ngân hàng, Số tài khoản thụ hưởng và mức độ rủi ro ngay trên App.
  3. Kiểm tra và ghi chú cách bật quyền *Chạy nền / Tự khởi chạy / Hiển thị cửa sổ pop-up* nếu test trên các dòng máy Xiaomi (MIUI), OPPO (ColorOS) hoặc Samsung (OneUI).
- **Đầu ra (Output) & Yêu cầu nghiệm thu:**
  - Cuộc gọi đến từ số lạ nằm trong danh sách đen (hoặc thông báo tin nhắn chứa STK `1029384756`) bật ngay biểu ngữ cảnh báo đỏ trên máy Android thật; quét mã VietQR đọc và chấm điểm chính xác.

#### Đầu việc MB-3: Đóng gói bản phát hành `SmartGuard-release.apk` & Quay Clip Demo Thực tế trên 2 Máy Android
- **Deadline:** **`18/12/2026`**
- **Đầu vào (Input):** 2 điện thoại Android thật (Máy 1: người cần bảo vệ; Máy 2: người thân bảo hộ đã liên kết SĐT trên App).
- **Nội dung công việc cần làm:**
  1. Ký số (Generate Signed APK) xuất tệp **`SmartGuard-release.apk`** gửi cho Tiến đăng lên mục **GitHub Releases** của kho mã nguồn (đúng cam kết mục 5.3 `PA01_PROPOSAL.md`).
  2. Phối hợp dùng SIM phụ gọi hoặc nhắn tin chứa STK đen vào Máy 1 -> quay video thực tế cảnh Máy 1 bật cảnh báo đỏ + phát âm thanh cảnh báo, và Máy 2 nhận được thông báo đẩy FCM SOS khẩn cấp trong dưới 1 giây. Gửi clip gốc này cho Quyền ghép vào Video Demo tổng hợp.
- **Đầu ra (Output):** Tệp `SmartGuard-release.apk` cài đặt mượt và video quay thực tế luồng Mobile + SOS.

---

### 3.3. SỈN THĂNG QUYỀN (`24120425`) — Phụ trách Dữ liệu Thực tế, Kiểm thử Nghiệm thu (UAT) & Slide / Video Bảo vệ

> **Điểm xuất phát rất thuận lợi:** Toàn bộ pipeline GitHub Actions CI, 50 ca kiểm thử tự động `pytest` và tập đồ thị 1.150 nút đã được Tiến thiết lập xanh 100%. Quyền không phải mất thời gian dựng hạ tầng Docker mà tập trung vào **chất lượng dữ liệu demo thực tế Việt Nam, kiểm thử chéo sản phẩm thật và bộ tư liệu thuyết trình điểm cao**.

#### Đầu việc QA-1: Chuẩn bị Bộ Dữ liệu Thực tế Việt Nam, Nạp Demo & Đo Độ Chính Xác (`NFR-2`)
- **Deadline:** **`14/12/2026`**
- **Đầu vào (Input):**
  - Mục `2.4` và `2.5` trong `docs/PA04_TEST_REPORT.md`.
  - Trang Swagger trực tuyến `https://smartguard-backend-api-re89.onrender.com/docs` (các API `/verify/post`, `/verify/vietqr`, `/reports/submit`, `/admin/reports/{id}/moderate`).
- **Nội dung công việc cần làm:**
  1. Sưu tầm và biên tập bộ mẫu kiểm thử thực tế tại Việt Nam lưu gọn vào thư mục `scripts/demo_samples/` (không chứa thông tin nhạy cảm cá nhân thật):
     - **20 mẫu bài đăng / tin nhắn tiếng Việt** phủ đủ 4 kịch bản: lừa cọc phòng trọ sinh viên, tuyển CTV Shopee/TikTok làm nhiệm vụ, giả danh công an/tòa án/shipper, và tin nhắn giao dịch sạch bình thường (để đối chứng không báo nhầm).
     - **10 ảnh / chuỗi mã thanh toán VietQR** hợp lệ và 2 ảnh không có QR.
     - **5 ảnh biên lai chuyển khoản mẫu** (dùng để demo gửi tố cáo và so khớp trùng ảnh `pHash`).
  2. Dùng tài khoản người dùng & admin nạp khoảng **5–8 hồ sơ vụ việc tiêu biểu** có mô tả tiếng Việt chân thực lên hệ thống qua `/reports/submit` và duyệt `APPROVED` qua `/admin/reports/{id}/moderate` (nhớ đăng nhập admin lấy Bearer token) để trang Web và đồ thị có dữ liệu demo rất thật.
  3. Chạy đối chiếu 20 bài đăng + 10 mã VietQR qua API `/verify/post` và `/verify/vietqr`, lập bảng thống kê tỷ lệ trích xuất đúng thực thể & giải mã QR (mục tiêu đạt `>= 90%` theo tiêu chí `NFR-2` của `PA04`) để lấy bảng số liệu đưa vào Slide bảo vệ.
- **Đầu ra (Output) & Yêu cầu nghiệm thu:**
  - Thư mục `scripts/demo_samples/` chứa bộ mẫu demo + bảng thống kê kết quả đo `NFR-2` ngắn gọn.

#### Đầu việc QA-2: Kiểm thử Nghiệm thu Toàn trình (End-to-End UAT) trên Web Vercel & App APK
- **Deadline:** **`19/12/2026`**
- **Đầu vào (Input):**
  - Link Web Vercel từ Hoàng Khang (`18/12`) và tệp `SmartGuard-release.apk` từ Trương Bảo Nguyên (`18/12`).
  - Danh sách ca kiểm thử trong `docs/PA04_TEST_REPORT.md`.
- **Nội dung công việc cần làm:**
  1. Trước khi bấm test, mở link `https://smartguard-backend-api-re89.onrender.com/keepalive?db=true` một lần để đảm bảo cả Render, Supabase và Neo4j Aura đều đang thức.
  2. Thực thi kiểm thử đầu-cuối (End-to-End) trên giao diện thật của Web và Android theo 4 luồng cốt lõi:
     - *Luồng 1:* Đăng ký, đăng nhập người dùng/admin, khóa thử 1 tài khoản rác và xác nhận bị chặn đăng nhập (`TC-01`, `TC-02`, `TC-33`).
     - *Luồng 2:* Dán bài đăng thuê trọ kèm VietQR & ảnh lên Web -> kiểm tra dải cảnh báo đòn tâm lý, kịch bản What-If 3 bước, cây điểm phạt và đồ thị liên kết Cytoscape (`TC-12`, `TC-18`, `TC-22`, `TC-34`).
     - *Luồng 3:* Gửi tố cáo kèm ảnh biên lai -> vào trang `/admin` bấm Duyệt -> kiểm tra cảnh báo khu vực 3 km và gửi khiếu nại chính chủ 48h gỡ nhãn (`TC-26`, `TC-28`, `TC-30`).
     - *Luồng 4:* Cài `SmartGuard-release.apk` kiểm tra tra cứu nhanh, quét QR và cảnh báo SOS (`TC-05`, `TC-10`).
  3. Báo ngay các lỗi giao diện/luồng (nếu có) lên nhóm trong ngày `19/12` để Khang, Nguyên, Tiến xử lý dứt điểm trước `23:59 19/12` (**Đóng băng tính năng — Feature Freeze**), đồng thời chụp bộ ảnh màn hình thực tế sắc nét cho từng tính năng.
- **Đầu ra (Output):** Hệ thống sạch lỗi nghiêm trọng, đủ bộ ảnh chụp màn hình sản phẩm thật.

#### Đầu việc QA-3: Xây dựng Slide Thuyết trình Bảo vệ & Biên tập Video Demo Tổng hợp (3–5 phút)
- **Deadline:** **`21/12/2026`**
- **Đầu vào (Input):** Bộ ảnh chụp màn hình thật (QA-2), số liệu thực nghiệm (QA-1) và đoạn clip quay 2 điện thoại Android thật của Nguyên (MB-3).
- **Nội dung công việc cần làm:**
  1. Thiết kế **Slide báo cáo bảo vệ đồ án** súc tích, rõ ràng gồm: Bài toán & Điểm khác biệt của Đồ thị Liên kết -> Kiến trúc 2 nhánh (Fast-Path / Deep-Path) & Lưu trữ kép (PostgreSQL + Neo4j) -> Công thức Điểm tín nhiệm 3 bước -> Demo sản phẩm & Kết quả kiểm thử (50 pytest, 1.150 nút `< 140 ms`, độ chính xác `>= 90%`).
  2. Biên tập **01 Video Demo dự phòng hoàn chỉnh (3–5 phút, độ phân giải 1080p)** ghép liền mạch cả phần quay Web trên Vercel và phần quay 2 máy Android thật của Nguyên (đề phòng rớt mạng hoặc trục trặc thiết bị tại phòng bảo vệ).
- **Đầu ra (Output):** File Slide hoàn chỉnh + Video Demo MP4 1080p sẵn sàng nộp và bảo vệ.

---

### 3.4. ĐẶNG QUANG TIẾN (`24120149`) — Nhóm trưởng / Trực vận hành Backend & Đóng gói Bàn giao

- **Đã hoàn thành (`10/12`):** Toàn bộ Backend API, 19 bảng Supabase + Storage, 1.150 nút Neo4j AuraDB, xoay vòng 12 khóa Gemini, Google Safe Browsing, Firebase FCM, 50/50 pytest, khung `web/` + `mobile/` và server Render HTTPS.
- **Công việc duy trì (`10/12 – 21/12`):**
  1. **Ngày `10/12`:** Cài monitor miễn phí trên UptimeRobot / Cron-job.org gọi `https://smartguard-backend-api-re89.onrender.com/keepalive` mỗi **10 phút** (và `?db=true` mỗi **24 giờ**) để giữ cả Render, Supabase, Neo4j Aura luôn thức 24/7 cho nhóm làm việc; gửi riêng file `google-services.json` cho Trương Bảo Nguyên.
  2. **Ngày `11/12 – 19/12`:** Review & merge các Pull Request của Khang (`web/`), Nguyên (`mobile/`), Quyền (`scripts/`); trực hỗ trợ ngay nếu Web hoặc Android cần tinh chỉnh dữ liệu trả về từ API.
  3. **Ngày `20/12 – 21/12`:** Đăng tải `SmartGuard-release.apk` lên **GitHub Releases**, gắn thẻ phiên bản **`v1.0.0`**, rà soát lần cuối toàn bộ repo sạch đẹp trước giờ nộp bài và phân chia phần nói khi bảo vệ đồ án.

---

## 4. Lịch trình các cột mốc kiểm tra chung (Milestones `10/12 – 21/12`)

| Hạn chót (`dd/mm`) | Cột mốc bàn giao bắt buộc | Thành viên chịu trách nhiệm |
| :---: | :--- | :--- |
| **`10/12`** | Server Render HTTPS, Supabase 19 bảng, Neo4j 1.150 nút sống 24/7; phát hành bản phân công này. | **Tiến** (`24120149`) |
| **`13/12`** | **Web** xong trang `/login` + phân quyền JWT; **Mobile** mở Android Studio build thành công `app-debug.apk` gọi API thật. | **Khang** (`24120334`), **Nguyên** (`24120397`) |
| **`14/12`** | Nạp xong bộ dữ liệu mẫu tiếng Việt thực tế lên hệ thống và đo xong bảng độ chính xác `NFR-2`. | **Quyền** (`24120425`) |
| **`16/12`** | **Web** xong bản đồ Leaflet 3 km + quản trị Ngân hàng/Khóa user; **Mobile** xong Popup Cảnh báo Đỏ + Quét VietQR Camera. | **Khang** (`24120334`), **Nguyên** (`24120397`) |
| **`18/12`** | **Web** lên sóng Vercel HTTPS; **Mobile** xuất file `SmartGuard-release.apk` + quay xong clip 2 máy thật nổ SOS. | **Khang** (`24120334`), **Nguyên** (`24120397`) |
| **`19/12`** | Hoàn tất kiểm thử nghiệm thu toàn trình (UAT) trên Vercel + APK; sửa hết lỗi và **Đóng băng tính năng (`23:59`)**. | **Quyền** (`24120425`) + Cả nhóm |
| **`21/12`** | Hoàn thành Slide bảo vệ, Video Demo 1080p, phát hành GitHub Release `v1.0.0` kèm APK & diễn tập báo cáo. | **Cả 4 thành viên** |
