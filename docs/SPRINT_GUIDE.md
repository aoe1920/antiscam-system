# Phân công công việc chi tiết

- **API Production:** `https://smartguard-hcmus-api.onrender.com/api/v1`
- **Swagger UI:** `https://smartguard-hcmus-api.onrender.com/docs`

---

## 1. Đồ án hiện tại

### Đang có và hoạt động
- **Backend API:** Triển khai trên Render Singapore với 7 nhóm endpoint gồm `auth`, `verify`, `graph`, `reports`, `disputes`, `sos` và `admin`; vượt qua 49 ca kiểm thử tự động `pytest`.
- **Cơ sở dữ liệu & Lưu trữ:** Supabase PostgreSQL 16 đã khởi tạo đủ 19 bảng chuẩn 3NF, bật RLS, có sẵn danh mục tham chiếu gồm 5 ngân hàng Napas, 4 loại vụ việc, 14 tham số hệ thống và bucket Storage `evidence`. Neo4j AuraDB đã tạo đủ `CONSTRAINT` và `INDEX`.
- **Dịch vụ ngoài:** Đã kết nối Gemini Flash-Lite xoay vòng 12 khóa qua 4 project, Google Safe Browsing API v4 và Firebase Cloud Messaging HTTP v1.
- **Web Frontend:** Mã nguồn Next.js 14 tại `web/` đã có trang kiểm chứng đa phương thức, đồ thị Cytoscape.js, biểu mẫu tố cáo/khiếu nại và bảng quản trị; đã vượt qua `npm run build`.
- **Mobile Android:** Mã nguồn Kotlin tại `mobile/` đã có `SmartGuardCallScreeningService`, `SmartGuardNotificationListenerService`, `SmartGuardFcmService` và màn hình Jetpack Compose.

### Điểm còn thiếu sót cần hoàn thiện
- **Dữ liệu thật:** Toàn bộ dữ liệu giả đã bị xóa sạch; Neo4j AuraDB và bảng `malicious_domains` hiện đang trống, đồng thời chưa có tài khoản người dùng/quản trị viên thật trên Supabase.
- **Web Frontend:** Thiếu trang `/login` xử lý JWT và phân quyền menu quản trị, thiếu bản đồ cảnh báo bán kính 3 km bằng Leaflet, thiếu giao diện quản lý danh mục ngân hàng và khóa tài khoản trên `/admin`, và chưa triển khai lên Vercel.
- **Mobile Android:** Thiếu `gradlew` wrapper và tệp `google-services.json` cục bộ, chưa biên dịch `.apk`, chưa hoàn thiện cửa sổ cảnh báo đỏ nổi đè màn hình `SYSTEM_ALERT_WINDOW` và tính năng quét mã VietQR bằng camera ML Kit.
- **Kiểm thử & Bàn giao:** Chưa có bộ dữ liệu mẫu tiếng Việt từ nguồn uy tín, chưa chạy kiểm thử nghiệm thu toàn trình trên Web Vercel và APK thật, chưa có slide bảo vệ và video demo.

---

## 2. Ma trận quy tắc làm việc

| Thành viên | MSSV | Phân hệ đảm nhận | Thư mục sở hữu | Nhánh Git |
| :--- | :---: | :--- | :--- | :--- |
| Đặng Quang Tiến | `24120149` | Backend & Cloud | `backend/`, `scripts/`, `render.yaml`, `docs/` | `feature/backend-*` |
| Hoàng Khang | `24120334` | Web Frontend | `web/` | `feature/web-*` |
| Trương Bảo Nguyên | `24120397` | Mobile Android | `mobile/` | `feature/mobile-*` |
| Sỉn Thăng Quyền | `24120425` | QA & Data | `scripts/demo_samples/`, tài liệu kiểm thử | `feature/qa-*` |

**Quy tắc bắt buộc:**
1. Không sửa chéo thư mục của thành viên khác; khi cần đổi định dạng JSON của API, báo trước để cập nhật `docs/API_CONTRACT.md`.
2. Tuyệt đối không đưa khóa bí mật, mật khẩu hoặc tệp `google-services.json` lên Git; Web và Mobile gọi trực tiếp máy chủ Render công khai, không cần tệp `.env` của Backend.
3. Không push trực tiếp lên `main`; luôn tách nhánh `feature/...` từ `main` mới nhất, chạy kiểm thử cục bộ đạt rồi mở Pull Request và đợi CI `test-and-lint` xanh trước khi gộp.

---

## 3. Phân công chi tiết

### 3.1. Đặng Quang Tiến (`24120149`) — Backend & Cloud

#### Việc BE-1: Duy trì vận hành Cloud & Nạp dữ liệu nguồn uy tín
- **Deadline:** `14/12`
- **Đầu vào:** Máy chủ Render Singapore, Supabase, Neo4j AuraDB, các nguồn dữ liệu công khai gồm `tinnhiemmang.vn`, OpenPhish, URLhaus.
- **Công việc:**
  1. Thiết lập cronjob gọi `/keepalive` mỗi 10 phút và `/keepalive?db=true` mỗi 24 giờ để giữ Render, Supabase và Neo4j AuraDB không tự ngủ.
  2. Xây dựng script trích xuất tên miền lừa đảo thật từ OpenPhish / URLhaus / NCSC nạp vào bảng `malicious_domains` trên Supabase và nút `Domain` trên Neo4j AuraDB.
  3. Gửi riêng tệp `google-services.json` cho Trương Bảo Nguyên; rà soát và gộp Pull Request của các thành viên.
- **Đầu ra:** Máy chủ hoạt động liên tục 24/7 và cơ sở dữ liệu có dữ liệu tên miền độc hại thật.

#### Việc BE-2: Hỗ trợ tích hợp & Đóng gói phát hành `v1.0.0`
- **Deadline:** `26/12`
- **Đầu vào:** Phản hồi lỗi từ Web/Mobile khi ghép nối thật và tệp `SmartGuard-release.apk` từ Nguyên.
- **Công việc:** Xử lý các lỗi phát sinh khi Web Vercel và Android gọi API thật, đăng tải tệp APK lên GitHub Releases và gắn nhãn phiên bản `v1.0.0`.
- **Đầu ra:** Bản phát hành `v1.0.0` hoàn chỉnh trên GitHub.

---

### 3.2. Hoàng Khang (`24120334`) — Web Frontend

#### Việc FE-1: Trang `/login`, Lưu JWT & Phân quyền giao diện
- **Deadline:** `16/12`
- **Đầu vào:** Các endpoint `/api/v1/auth/register`, `/api/v1/auth/login`, `/api/v1/auth/me` trong `docs/API_CONTRACT.md`; tệp `web/src/lib/api.ts` và `web/src/app/layout.tsx`.
- **Công việc:**
  1. Tạo `web/src/app/login/page.tsx` gồm hai chế độ Đăng nhập và Đăng ký để tạo tài khoản thật trên Supabase.
  2. Lưu `access_token` và thông tin người dùng vào `localStorage`; gắn `Authorization: Bearer <access_token>` vào `apiClient` cho mọi request.
  3. Cập nhật thanh điều hướng ở `web/src/app/layout.tsx`: chỉ hiển thị liên kết `/admin` khi tài khoản có vai trò `admin`, đồng thời truyền `user_id` khi gọi kiểm chứng.
- **Đầu ra:** Luồng đăng ký, đăng nhập và ẩn/hiện menu quản trị hoạt động đúng với dữ liệu thật trên Supabase.

#### Việc FE-2: Bản đồ cảnh báo 3 km & Bổ sung chức năng `/admin`
- **Deadline:** `20/12`
- **Đầu vào:** API `/api/v1/alerts/nearby`, `/api/v1/admin/banks`, `/api/v1/admin/users/{phone}/status`; tệp `web/src/app/page.tsx` và `web/src/app/admin/page.tsx`.
- **Công việc:**
  1. Cài đặt thư viện `leaflet` nền OpenStreetMap, nhúng bản đồ vẽ vòng tròn bán kính 3 km và ghim đỏ vị trí cảnh báo tại `web/src/app/page.tsx`.
  2. Bổ sung vào `web/src/app/admin/page.tsx` phần quản lý danh mục ngân hàng Napas và thao tác khóa/mở khóa tài khoản người dùng.
  3. Hoàn thiện bố cục hiển thị trên màn hình máy tính và điện thoại.
- **Đầu ra:** Giao diện Web đủ chức năng và chạy `npm run build` không lỗi TypeScript.

#### Việc FE-3: Triển khai Web lên Vercel
- **Deadline:** `23/12`
- **Đầu vào:** Nhánh `main` đã hợp nhất `FE-1` và `FE-2`.
- **Công việc:** Kết nối thư mục `web` lên Vercel, cấu hình biến `NEXT_PUBLIC_API_URL=https://smartguard-hcmus-api.onrender.com/api/v1` và triển khai.
- **Đầu ra:** Đường dẫn Web HTTPS công khai gửi nhóm kiểm thử.

---

### 3.3. Trương Bảo Nguyên (`24120397`) — Mobile Android

#### Việc MB-1: Cấu hình Android Studio, Gradle Wrapper & Build `app-debug.apk`
- **Deadline:** `16/12`
- **Đầu vào:** Thư mục `mobile/` và tệp `google-services.json` nhận riêng từ Tiến.
- **Công việc:**
  1. Chép `google-services.json` vào `mobile/app/google-services.json`, mở `mobile/` trong Android Studio và đồng bộ Gradle.
  2. Sinh bộ tệp `gradlew` và thư mục `gradle/wrapper/` đưa lên nhánh `feature/mobile-*`.
  3. Biên dịch `app-debug.apk`, cài lên điện thoại Android 8.0+ thật, cấp 3 quyền bảo vệ nền và kiểm tra đăng ký/tra cứu kết nối tới máy chủ Render.
- **Đầu ra:** PR bổ sung Gradle Wrapper và tệp `app-debug.apk` chạy được trên thiết bị thật.

#### Việc MB-2: Cửa sổ cảnh báo đỏ đè màn hình & Quét mã VietQR Camera
- **Deadline:** `20/12`
- **Đầu vào:** `SmartGuardCallScreeningService.kt`, `MainActivity.kt`, thư viện ML Kit Barcode Scanning đã khai báo trong `build.gradle.kts`, API `/api/v1/verify/vietqr`.
- **Công việc:**
  1. Triển khai cửa sổ nổi qua `WindowManager` với quyền `SYSTEM_ALERT_WINDOW` hoặc thông báo ưu tiên cao khi cuộc gọi lạ hoặc thông báo tin nhắn đạt mức `CRITICAL`, kèm bộ đếm thời lượng cuộc gọi quá 10 giây để kích hoạt SOS.
  2. Bổ sung màn hình mở Camera quét mã VietQR qua ML Kit và gửi chuỗi giải mã lên `/api/v1/verify/vietqr` để hiển thị ngân hàng, số tài khoản thụ hưởng và mức rủi ro.
- **Đầu ra:** Cảnh báo đỏ nổi trực tiếp trên màn hình khi gặp thực thể nguy hiểm và quét được mã VietQR từ camera.

#### Việc MB-3: Đóng gói `SmartGuard-release.apk` & Quay clip 2 máy thật
- **Deadline:** `23/12`
- **Đầu vào:** Hai điện thoại Android thật đã cài ứng dụng và liên kết bảo hộ gia đình với nhau.
- **Công việc:** Ký số xuất tệp `SmartGuard-release.apk` gửi Tiến phát hành trên GitHub Releases; thực hiện cuộc gọi hoặc tin nhắn từ thực thể vi phạm thật đã nạp vào hệ thống, quay lại cảnh báo đỏ trên máy nhận và thông báo đẩy FCM trên máy người bảo hộ.
- **Đầu ra:** Tệp `SmartGuard-release.apk` và đoạn video gốc luồng Mobile + SOS.

---

### 3.4. Sỉn Thăng Quyền (`24120425`) — QA & Data

#### Việc QA-1: Thu thập dữ liệu thật, Nạp hồ sơ mẫu & Đo độ chính xác `NFR-2`
- **Deadline:** `18/12`
- **Đầu vào:** Các nguồn cảnh báo công khai tại Việt Nam gồm `tinnhiemmang.vn`, `chongluadao.vn`, cổng thông tin Bộ Công An; Swagger UI trên Render.
- **Công việc:**
  1. Thu thập tối thiểu 20 mẫu kịch bản văn bản lừa đảo và tin nhắn sạch đối chứng, 10 mã thanh toán VietQR kiểm thử và 5 ảnh chứng từ mẫu lưu vào `scripts/demo_samples/`.
  2. Đăng ký tài khoản trên hệ thống thật, gửi báo cáo qua `/reports/submit` và phối hợp duyệt `APPROVED` để hình thành đồ thị liên kết thật trên Neo4j AuraDB phục vụ kiểm thử Web và Mobile.
  3. Đối chiếu kết quả trích xuất thực thể và giải mã QR qua `/verify/post` và `/verify/vietqr`, lập bảng tỷ lệ chính xác theo tiêu chí `>= 90%` của `PA04`.
- **Đầu ra:** Bộ dữ liệu `scripts/demo_samples/`, đồ thị dữ liệu thật trên hệ thống và bảng kết quả đo `NFR-2`.

#### Việc QA-2: Kiểm thử nghiệm thu toàn trình trên Web Vercel & APK
- **Deadline:** `25/12`
- **Đầu vào:** Link Web Vercel của Khang, tệp `SmartGuard-release.apk` của Nguyên và danh sách 34 ca kiểm thử trong `docs/PA04_TEST_REPORT.md`.
- **Công việc:** Thực thi kiểm thử đầu-cuối toàn bộ các luồng đăng nhập, thẩm định đa phương thức, đồ thị Cytoscape.js, bản đồ 3 km, tố cáo, duyệt báo cáo, khiếu nại 48 giờ làm việc và SOS trên Android; báo lỗi để nhóm xử lý dứt điểm trước `23:59 25/12` và chụp bộ ảnh màn hình thực tế.
- **Đầu ra:** Bảng ghi nhận lỗi đã đóng hết và bộ ảnh chụp màn hình sản phẩm.

#### Việc QA-3: Slide thuyết trình & Video Demo 1080p
- **Deadline:** `27/12`
- **Đầu vào:** Kết quả đo `QA-1`, bộ ảnh chụp màn hình `QA-2` và clip Android từ `MB-3`.
- **Công việc:** Hoàn thiện slide báo cáo cuối kỳ và dựng video demo dài 3 đến 5 phút độ phân giải 1080p bao gồm cả luồng Web và luồng 2 máy Android thật.
- **Đầu ra:** Tệp Slide và Video Demo MP4 sẵn sàng bảo vệ.

---

## 4. Cột mốc kiểm tra

| Ngày | Cột mốc bàn giao | Phụ trách |
| :---: | :--- | :--- |
| `14/12` | Cronjob giữ thức 24/7 và nạp xong dữ liệu tên miền độc hại thật vào DB | Đặng Quang Tiến |
| `16/12` | Web xong `/login` và phân quyền; Mobile xong `gradlew` và `app-debug.apk` | Hoàng Khang, Trương Bảo Nguyên |
| `18/12` | Xong bộ dữ liệu thật `scripts/demo_samples/`, nạp hồ sơ duyệt lên DB và đo `NFR-2` | Sỉn Thăng Quyền |
| `20/12` | Web xong bản đồ 3 km + quản trị đầy đủ; Mobile xong Popup đỏ + quét VietQR | Hoàng Khang, Trương Bảo Nguyên |
| `23/12` | Web lên Vercel HTTPS; Mobile xong `SmartGuard-release.apk` và clip 2 máy thật | Hoàng Khang, Trương Bảo Nguyên |
| `25/12` | Xong kiểm thử toàn trình trên sản phẩm thật và đóng băng tính năng lúc `23:59` | Sỉn Thăng Quyền & cả nhóm |
| `26/12` | Phát hành GitHub Release `v1.0.0` kèm tệp `SmartGuard-release.apk` | Đặng Quang Tiến |
| `27/12` | Hoàn tất Slide bảo vệ, Video Demo 1080p và diễn tập báo cáo | Cả 4 thành viên |
