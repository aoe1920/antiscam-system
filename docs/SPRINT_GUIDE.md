# Phân công công việc chi tiết

- **API Production:** `https://smartguard-hcmus-api.onrender.com/api/v1`
- **Swagger UI:** `https://smartguard-hcmus-api.onrender.com/docs`

---

## 1. Đồ án hiện tại

### Đang có và hoạt động
- **Backend API:** Triển khai trên Render Singapore với 7 nhóm endpoint gồm `auth`, `verify`, `graph`, `reports`, `disputes`, `sos` và `admin`; lưu trữ thật trên Supabase PostgreSQL, vận hành 24/7 qua UptimeRobot và vượt qua 74 ca kiểm thử tự động `pytest`.
- **Cơ sở dữ liệu & Lưu trữ:** Supabase PostgreSQL 16 đã khởi tạo đủ 19 bảng chuẩn 3NF, bật RLS, có sẵn 77 ngân hàng Napas, 2.837 tên miền độc hại, 4 loại vụ việc, 14 tham số hệ thống, tài khoản quản trị/người dùng và bucket Storage `evidence`. Neo4j AuraDB đã đồng bộ 2.837 nút `Domain`.
- **Dịch vụ ngoài:** Đã kết nối Gemini Flash-Lite xoay vòng 12 khóa qua 4 project, Google Safe Browsing API v4 và Firebase Cloud Messaging HTTP v1.
- **Web Frontend:** Đã hợp nhất giao diện Liquid Water và `FE-1` (trang `/login`, lưu JWT, phân quyền menu `/admin`, gửi `user_id` khi kiểm chứng) tại `web/`; vượt qua `vitest` (275 test), `lint`, `typecheck` và `npm run build`.
- **Mobile Android:** Đã hoàn tất `MB-1` với Gradle Wrapper, biên dịch `app-debug.apk` và cấu hình bí mật `GOOGLE_SERVICES_JSON` trên GitHub Actions.

### Điểm còn thiếu sót cần hoàn thiện
- **Dữ liệu vụ việc thật:** Chưa có báo cáo `APPROVED` trong `scam_reports`, `phone_numbers`, `bank_accounts` và chưa có cạnh liên kết trên Neo4j AuraDB để kiểm thử đồ thị và quay video 2 máy thật.
- **Web Frontend:** Thiếu bản đồ cảnh báo bán kính 3 km bằng Leaflet, thiếu giao diện quản lý danh mục ngân hàng và khóa tài khoản trên `/admin` (đang có trên nhánh `origin/feature/web-map-admin`, chờ mở PR), và chưa triển khai lên Vercel.
- **Mobile Android:** Chưa xuất bản `SmartGuard-release.apk` đã ký số và chưa quay video kiểm thử thực tế trên hai máy Android thật.
- **Kiểm thử & Bàn giao:** Nhánh `origin/qa-data` chưa cập nhật kết quả chạy lại trên bản Backend `bc0511a` và chưa mở Pull Request; chưa hoàn tất nghiệm thu `QA-2`, slide bảo vệ và video demo.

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
4. Dù có mốc hạn chót, mỗi thành viên chủ động bắt tay làm ngay khi hết điều kiện chờ để rút ngắn tiến độ chung của nhóm.

---

## 3. Luồng phụ thuộc công việc

```text
[BE-1: Dữ liệu nguồn & Keepalive] ──┐
[FE-1, FE-2: Web /login, Map, Admin] ──► [FE-3: Deploy Vercel] ──┐
[MB-1: Build APK] ──► [MB-2: Test 2 máy & Release APK] ──────────┼──► [QA-2: UAT Toàn trình] ──► [BE-2: Release v1.0.0]
[QA-1: Thu thập & Nạp Data thật] ────────────────────────────────┘                                        │
                                                                                                          ▼
                                                                                             [QA-3: Slide & Video Demo]
```

---

## 4. Phân công chi tiết

### 4.1. Đặng Quang Tiến (`24120149`) — Backend & Cloud

#### ✅ Việc BE-1: Duy trì vận hành Cloud & Nạp dữ liệu nguồn uy tín
- **Chờ:** Không
- **Deadline:** `14/12`
- **Input:** Render Singapore, Supabase, Neo4j AuraDB, nguồn `tinnhiemmang.vn`, OpenPhish, URLhaus.
- **Công việc:**
  - [x] 1. Thiết lập UptimeRobot gọi `/keepalive` và `/keepalive?db=true` để giữ Render, Supabase và Neo4j AuraDB không tự ngủ.
  - [x] 2. Xây dựng script trích xuất tên miền lừa đảo thật từ OpenPhish / URLhaus / NCSC nạp vào bảng `malicious_domains` trên Supabase và nút `Domain` trên Neo4j AuraDB.
  - [x] 3. Gửi riêng tệp `google-services.json` cho Trương Bảo Nguyên; rà soát và gộp Pull Request của các thành viên.
- **Output:** Máy chủ chạy 24/7 và dữ liệu tên miền độc hại thật trong DB.

#### ⬜ Việc BE-2: Hỗ trợ tích hợp & Đóng gói phát hành `v1.0.0`
- **Chờ:** `MB-2`, `QA-2`
- **Deadline:** `26/12`
- **Input:** Phản hồi lỗi tích hợp từ Web/Mobile và tệp `SmartGuard-release.apk` từ Nguyên.
- **Công việc:** Xử lý các lỗi phát sinh khi Web Vercel và Android gọi API thật, đăng tải tệp APK lên GitHub Releases và gắn nhãn phiên bản `v1.0.0`.
- **Output:** Bản phát hành `v1.0.0` trên GitHub.

---

### 4.2. Hoàng Khang (`24120334`) — Web Frontend

#### ✅ Việc FE-1: Trang `/login`, Lưu JWT & Phân quyền giao diện
- **Chờ:** Không
- **Deadline:** `16/12`
- **Input:** API `/auth/register`, `/auth/login`, `/auth/me` trong `docs/API_CONTRACT.md`; `web/src/lib/api.ts`, `web/src/app/layout.tsx`.
- **Công việc:**
  - [x] 1. Tạo `web/src/app/login/page.tsx` gồm hai chế độ Đăng nhập và Đăng ký để tạo tài khoản thật trên Supabase.
  - [x] 2. Lưu `access_token` và thông tin người dùng vào `localStorage`; gắn `Authorization: Bearer <access_token>` vào `apiClient` cho mọi request.
  - [x] 3. Cập nhật thanh điều hướng ở `web/src/app/layout.tsx`: chỉ hiển thị liên kết `/admin` khi tài khoản có vai trò `admin`, đồng thời truyền `user_id` khi gọi kiểm chứng.
- **Output:** Luồng đăng ký, đăng nhập và ẩn/hiện menu quản trị hoạt động với Supabase.

#### ⬜ Việc FE-2: Bản đồ cảnh báo 3 km & Bổ sung chức năng `/admin`
- **Chờ:** Không
- **Deadline:** `20/12`
- **Input:** API `/alerts/nearby`, `/admin/banks`, `/admin/users/{phone}/status`; `web/src/app/page.tsx`, `web/src/app/admin/page.tsx`.
- **Công việc:**
  - [ ] 1. Cài đặt thư viện `leaflet` nền OpenStreetMap, nhúng bản đồ vẽ vòng tròn bán kính 3 km và ghim đỏ vị trí cảnh báo tại `web/src/app/page.tsx`.
  - [ ] 2. Bổ sung vào `web/src/app/admin/page.tsx` phần quản lý danh mục ngân hàng Napas và thao tác khóa/mở khóa tài khoản người dùng.
  - [ ] 3. Hoàn thiện bố cục hiển thị trên màn hình máy tính và điện thoại.
- **Output:** Giao diện Web đủ chức năng và chạy `npm run build` không lỗi.

#### ⬜ Việc FE-3: Triển khai Web lên Vercel
- **Chờ:** `FE-1`, `FE-2`
- **Deadline:** `23/12`
- **Input:** Nhánh `main` đã hợp nhất `FE-1` và `FE-2`.
- **Công việc:** Kết nối thư mục `web` lên Vercel, cấu hình biến `NEXT_PUBLIC_API_URL=https://smartguard-hcmus-api.onrender.com/api/v1` và triển khai.
- **Output:** Đường dẫn Web HTTPS công khai gửi nhóm kiểm thử.

---

### 4.3. Trương Bảo Nguyên (`24120397`) — Mobile Android

#### ✅ Việc MB-1: Đồng bộ Android Studio, Sinh `gradlew` & Build `app-debug.apk`
- **Chờ:** Nhận `google-services.json` từ Tiến
- **Deadline:** `16/12`
- **Input:** Thư mục `mobile/` và tệp `google-services.json`.
- **Công việc:**
  - [x] 1. Chép `google-services.json` vào `mobile/app/google-services.json`, mở `mobile/` trong Android Studio và đồng bộ Gradle.
  - [x] 2. Sinh tệp `gradlew` / `gradlew.bat` và `gradle-wrapper.jar` đưa lên nhánh `feature/mobile-*`.
  - [x] 3. Biên dịch `app-debug.apk`, cài lên điện thoại Android 8.0+ thật, cấp 3 quyền bảo vệ nền và kiểm tra các nút tra cứu, quét QR, liên kết bảo hộ và phát SOS kết nối tới máy chủ Render.
- **Output:** PR bổ sung Gradle Wrapper và tệp `app-debug.apk` chạy được trên thiết bị thật.

#### ⬜ Việc MB-2: Đóng gói `SmartGuard-release.apk` & Quay clip 2 máy thật
- **Chờ:** `MB-1`, `BE-1` hoặc `QA-1`
- **Deadline:** `23/12`
- **Input:** Hai điện thoại Android thật đã cài ứng dụng và liên kết bảo hộ gia đình.
- **Công việc:**
  - [ ] 1. Tinh chỉnh giao diện nếu phát sinh lỗi hiển thị trên máy thật và ký số xuất tệp `SmartGuard-release.apk` gửi Tiến phát hành GitHub Releases và gửi Quyền test `QA-2`.
  - [ ] 2. Thực hiện cuộc gọi hoặc tin nhắn từ thực thể vi phạm thật đã nạp vào hệ thống, quay video cảnh máy nhận bật `RedAlertOverlayManager` đỏ đè màn hình và máy người bảo hộ nhận thông báo đẩy FCM SOS.
- **Output:** Tệp `SmartGuard-release.apk` và video gốc luồng Mobile + SOS.

---

### 4.4. Sỉn Thăng Quyền (`24120425`) — QA & Data

#### ⬜ Việc QA-1: Thu thập dữ liệu thật, Nạp hồ sơ mẫu & Đo độ chính xác `NFR-2`
- **Chờ:** Không
- **Deadline:** `18/12`
- **Input:** Nguồn `tinnhiemmang.vn`, `chongluadao.vn`, Bộ Công An; Swagger UI trên Render.
- **Công việc:**
  - [x] 1. Thu thập tối thiểu 20 mẫu kịch bản văn bản lừa đảo và tin nhắn sạch đối chứng, 10 mã thanh toán VietQR kiểm thử và 5 ảnh chứng từ mẫu lưu vào `scripts/demo_samples/` (đã đẩy trên nhánh `origin/qa-data`, chờ mở PR vào `main`).
  - [ ] 2. Đăng ký tài khoản trên hệ thống thật, gửi báo cáo qua `/reports/submit` và phối hợp duyệt `APPROVED` để hình thành đồ thị liên kết thật trên Neo4j AuraDB phục vụ kiểm thử Web và Mobile.
  - [ ] 3. Đối chiếu kết quả trích xuất thực thể và giải mã QR qua `/verify/post` và `/verify/vietqr`, lập bảng tỷ lệ chính xác theo tiêu chí `>= 90%` của `PA04`.
- **Output:** Bộ dữ liệu `scripts/demo_samples/`, đồ thị dữ liệu thật và bảng đo `NFR-2`.

#### ⬜ Việc QA-2: Kiểm thử nghiệm thu toàn trình trên Web Vercel & APK
- **Chờ:** `FE-3`, `MB-2`, `QA-1`
- **Deadline:** `25/12`
- **Input:** Link Web Vercel, tệp `SmartGuard-release.apk` và 34 ca kiểm thử trong `docs/PA04_TEST_REPORT.md`.
- **Công việc:** Thực thi kiểm thử đầu-cuối toàn bộ các luồng đăng nhập, thẩm định đa phương thức, đồ thị Cytoscape.js, bản đồ 3 km, tố cáo, duyệt báo cáo, khiếu nại 48 giờ làm việc và SOS trên Android; báo lỗi để nhóm xử lý dứt điểm trước `23:59 25/12` và chụp bộ ảnh màn hình thực tế.
- **Output:** Bảng ghi nhận lỗi đã đóng hết và bộ ảnh chụp màn hình sản phẩm.

#### ⬜ Việc QA-3: Slide thuyết trình & Video Demo 1080p
- **Chờ:** `QA-1`, `QA-2`, `MB-2`
- **Deadline:** `27/12`
- **Input:** Kết quả đo `QA-1`, bộ ảnh `QA-2` và clip Android `MB-2`.
- **Công việc:** Hoàn thiện slide báo cáo cuối kỳ và dựng video demo dài 3 đến 5 phút độ phân giải 1080p bao gồm cả luồng Web và luồng 2 máy Android thật.
- **Output:** Tệp Slide và Video Demo MP4 sẵn sàng bảo vệ.

---

## 5. Tóm tắt thứ tự ưu tiên & Hạn chót tối đa

| Trạng thái | Deadline | Đầu việc | Chờ | Phụ trách |
| :---: | :---: | :--- | :--- | :--- |
| ✅ | `14/12` | `BE-1`: Cronjob 24/7 & nạp tên miền độc hại thật | Không | Đặng Quang Tiến |
| ✅ | `16/12` | `FE-1`: Trang `/login` & phân quyền JWT | Không | Hoàng Khang |
| ✅ | `16/12` | `MB-1`: Đồng bộ Gradle & build `app-debug.apk` | `google-services.json` | Trương Bảo Nguyên |
| ⬜ | `18/12` | `QA-1`: Thu thập mẫu thật, nạp DB & đo `NFR-2` | Không | Sỉn Thăng Quyền |
| ⬜ | `20/12` | `FE-2`: Bản đồ 3 km & bổ sung trang `/admin` | Không | Hoàng Khang |
| ⬜ | `23/12` | `FE-3`: Triển khai Web lên Vercel HTTPS | `FE-1`, `FE-2` | Hoàng Khang |
| ⬜ | `23/12` | `MB-2`: Xuất `SmartGuard-release.apk` & quay clip 2 máy | `MB-1`, `QA-1`/`BE-1` | Trương Bảo Nguyên |
| ⬜ | `25/12` | `QA-2`: Kiểm thử toàn trình Web + APK & đóng lỗi | `FE-3`, `MB-2`, `QA-1` | Sỉn Thăng Quyền |
| ⬜ | `26/12` | `BE-2`: Phát hành GitHub Release `v1.0.0` kèm APK | `MB-2`, `QA-2` | Đặng Quang Tiến |
| ⬜ | `27/12` | `QA-3`: Slide bảo vệ & Video Demo 1080p | `QA-1`, `QA-2`, `MB-2` | Sỉn Thăng Quyền |
