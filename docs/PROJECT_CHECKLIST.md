# CHECKLIST THEO DÕI TIẾN ĐỘ TOÀN DỰ ÁN — SMARTGUARD

> **Dự án:** Hệ thống kiểm chứng và cảnh báo lừa đảo trực tuyến bằng đồ thị liên kết thực thể  
> **Nhóm 03 — Lớp 24_31 (FIT, HCMUS)** • Cập nhật lần cuối: `09/12/2026`

---

## 0. Nền tảng đã hoàn thành ✅

### Hồ sơ Học thuật & Quản lý Cấu hình
- [x] Hoàn thiện và đồng bộ bộ tài liệu `PA01` ([PA01_PROPOSAL.md](PA01_PROPOSAL.md)), `PA02` ([PA02_ANALYSIS.md](PA02_ANALYSIS.md)), `PA03` ([PA03_DESIGN.md](PA03_DESIGN.md)), `PA04` ([PA04_TEST_REPORT.md](PA04_TEST_REPORT.md)).
- [x] Chuẩn hóa hợp đồng tích hợp [API_CONTRACT.md](API_CONTRACT.md) và kế hoạch phân công [SPRINT_GUIDE.md](SPRINT_GUIDE.md).
- [x] Thiết lập GitHub Ruleset bảo vệ nhánh `main`, Pull Request Template, `CODEOWNERS` và GitHub Actions CI (`test-and-lint`).
- [x] Chuẩn hóa `Dockerfile` và `docker-compose.yml` cho cụm `PostgreSQL 16 + Neo4j 5.18 + FastAPI`.

### Backend Core, Web & Mobile Khung Chức năng
- [x] Lược đồ DDL 19 bảng PostgreSQL 3NF khớp Bảng 37 `PA03` (`backend/init-db/01-init.sql`) và 19 lớp thực thể (`backend/app/models/entities.py`).
- [x] Cụm API Xác thực (`/auth/register`, `/auth/login`, `/auth/me`) + chặn đăng nhập tài khoản bị khóa (`suspended` / `banned`).
- [x] Cụm API Kiểm chứng (`/verify/entity`, `/verify/post`, `/verify/vietqr`, `/verify/qr-image`, `/verify/url`, `/verify/image-phash`, `/verify/history`).
- [x] Lõi Chấm điểm 3 bước (`ScoringService`: công thức 4 trọng số, sàn nhãn theo số đòn tâm lý, ghi đè `CRITICAL` khi liên kết đồ thị `<= 3` bước).
- [x] Chiến lược & Adapter dịch vụ ngoài (`TransformerTacticClassifier` / `LinearTacticClassifier`, `GeminiWhatIf` / `TemplateWhatIf`, `GoogleSafeBrowsingAdapter`, `FcmAdapter`, `OutboxSyncService`).
- [x] Cụm API Cộng đồng, SOS & Quản trị (`/graph/entity-tree`, `/reports`, `/disputes` 48h + SHA-256 CCCD, `/sos/*`, `/alerts/nearby`, `/admin/*`).
- [x] Bộ kiểm thử tự động `pytest` đạt **48/48 PASSED** (`backend/tests/`).
- [x] Mã nguồn giao diện Web Next.js 14 (`web/`: cổng kiểm chứng, `TacticWarningBanner`, đồ thị `Cytoscape.js`, trang Tố cáo/Khiếu nại, trang Quản trị).
- [x] Mã nguồn ứng dụng Android Kotlin (`mobile/`: `SmartGuardCallScreeningService`, `SmartGuardNotificationListenerService`, `SmartGuardFcmService`, màn hình Jetpack Compose).

---

## 1. Mốc nộp bài ngắn hạn & Kiểm tra chạy thật cục bộ (P0: `09/12 – 12/12`)

- [x] **Nộp PA04 lên Moodle (trước `22:00 12/12/2026`):** Đã hoàn tất nộp ngày `09/12/2026`.
- [x] **Khởi tạo 19 bảng PostgreSQL 16 thật trên Supabase Cloud:** Đã kết nối Session Pooler (`aws-1-ap-northeast-1`), chạy thành công `scripts/init_supabase.py` tạo đủ **19 bảng + 14 tham số `system_configs` + 5 ngân hàng Napas**.
- [x] **Kiểm chứng Neo4j AuraDB thật:** Đã nối `neo4j+s://b1754b8c.databases.neo4j.io` (`db=b1754b8c`) vào `GraphService`, `OutboxSyncService` và `/api/v1/graph/entity-tree`.
- [x] **Kiểm tra build Web Next.js:** Đã chạy `npm install && npm run build` thành công 100% (0 lỗi TypeScript/SSR cho `/`, `/report`, `/admin` và `Cytoscape.js`).
- [ ] **Kiểm tra build Android Gradle:** Mở `mobile/` bằng Android Studio, sync Gradle, sinh `gradlew` wrapper và xuất thử `app-debug.apk`.

---

## 2. Chuyển Backend sang Lưu trữ Bền vững & Dịch vụ Ngoài Thật (Module A & B)

- [x] **Nối PostgreSQL thật (`SupabasePgStore`) cho các luồng đọc/ghi:** Đã đồng bộ `users`, `scam_reports`, `evidence_attachments`, `image_hashes`, `lookup_history`, `audit_logs` trực tiếp xuống Supabase PostgreSQL 16 (giữ fallback in-memory dưới 2.5s cho CI `pytest`).
- [x] **Lưu trữ file ảnh chứng từ thật (Supabase Storage):** Đã nối `SupabaseStorageAdapter` vào bucket public `evidence` và kiểm chứng tải ảnh biên lai thật lên `spizqisujgktmbshwbqq.supabase.co`.
- [x] **Bật Middleware phân quyền `admin`:** Đã gắn `require_admin_role` kiểm tra JWT `role == "admin"` cho toàn bộ router `backend/app/api/v1/endpoints/admin.py` (49/49 pytest pass).
- [x] **Tích hợp khóa dịch vụ ngoài thật trong `.env`:**
  - [x] Cấu hình 12 khóa `GEMINI_API_KEYS` xoay vòng xen kẽ qua 4 GCP Project trên model `gemini-3.1-flash-lite-preview` cho sinh kịch bản What-If (`NLPService`).
  - [x] Cấu hình `GOOGLE_SAFE_BROWSING_KEY` cho kiểm tra đường dẫn độc hại (`GoogleSafeBrowsingAdapter` — đã kiểm chứng bắt sống `SOCIAL_ENGINEERING` trên Google Safe Browsing v4).
  - [x] Tích hợp khóa Service Account `firebase-admin` (`smartguard-63673`) trong `FcmAdapter` để đẩy thông báo SOS HTTP v1 thật.
  - [x] Cài đặt thư viện hệ thống `libzbar0` vào `backend/Dockerfile` để `pyzbar` giải mã trực tiếp ảnh chụp mã QR thật qua `/verify/qr-image`.

---

## 3. Hoàn thiện Giao diện Web & Ứng dụng Android trên Thiết bị Thật (Module C & D)

### Web Frontend (`web/`)
- [ ] Thêm trang **Đăng nhập / Đăng ký**, lưu JWT và ẩn/hiện mục `/admin` trên thanh điều hướng đúng theo vai trò người dùng.
- [ ] Bổ sung bảng quản lý danh mục ngân hàng Napas (`/admin/banks`) và thao tác khóa/mở khóa tài khoản (`/admin/users/{phone}/status`) trên trang `/admin`.
- [ ] Nhúng bản đồ trực quan (Leaflet / OpenStreetMap) cho khu vực cảnh báo bán kính 3 km (`FR-4.1`).

### Mobile Android (`mobile/`)
- [x] Xây dựng màn hình xin cấp 3 quyền hệ thống Android ngay trên `MainActivity.kt` (**Caller ID & Spam App** `ROLE_CALL_SCREENING`, **Notification Access**, **Display over other apps** `SYSTEM_ALERT_WINDOW`) kèm đồng bộ FCM token và liên kết bảo hộ độc lập không cần Web.
- [ ] Cài đặt cửa sổ nổi `WindowManager` Red Alert Overlay đè trực tiếp lên màn hình cuộc gọi đến + hướng dẫn bật Autostart trên Xiaomi/OPPO/Samsung và theo dõi cuộc gọi `> 10 giây` để tự kích hoạt SOS (`TC-10`).
- [ ] Hoàn thiện màn hình **Quét mã VietQR bằng Camera** (ML Kit Barcode Scanning).
- [x] Thêm `google-services.json` (`smartguard-63673`, package `vn.edu.hcmus.smartguard`) vào `mobile/app/` và gắn plugin `com.google.gms.google-services` để nhận push notification FCM thật.

---

## 4. Dữ liệu Đồ thị, Mô hình AI & Đo đạc Nghiệm thu (`PA03` mục 4.3 & `PA04` mục 2.4–2.5)

- [x] **Mở rộng script nạp đồ thị lên 1.150 nút (`PA04` mục 2.4):** Đã nạp lên Neo4j AuraDB chính xác **1.150 nút / 998 cạnh** (300 `PhoneNumber`, 300 `BankAccount`, 150 `SocialProfile`, 50 `Domain`, 100 `ImageHash`, 200 `ScamReport`, 50 `User`), độ trễ truy vấn `shortestPath` 3 bước đạt **137.70 ms** (`< 500 ms` `NFR-1`).
- [ ] **Tích hợp trọng số mô hình phân loại đòn tâm lý:** Đóng gói mô hình `TF-IDF + Calibrated LinearSVC` (dự phòng) và/hoặc `PhoBERT-base-v2` / `ViSoBERT` (chính) vào `NLPService` theo mục 4.3 `PA03`.
- [ ] **Đo độ chính xác nhận diện (`NFR-2`):** Chạy kiểm định trên tập mẫu gán nhãn (tối thiểu 200 bài đăng + 100 ảnh QR) để xuất bảng số liệu đạt `>= 90%` đưa vào slide bảo vệ.

---

## 5. Triển khai Cloud, CI Mở rộng & Bàn giao Cuối kỳ (Sprint 4)

- [x] **Mở rộng GitHub Actions CI (`.github/workflows/ci.yml`):** Đã bổ sung bước kiểm tra `npm ci && npm run build` cho thư mục `web/` song song với `pytest` của `backend/`.
- [ ] **Triển khai môi trường Cloud Demo 24/7:**
  - [x] PostgreSQL 16 (19 bảng) & File Storage (`evidence`) trên **Supabase**.
  - [x] Neo4j 5 trên **Neo4j AuraDB** (đã nạp sẵn 1.150 nút / 998 cạnh, độ trễ `< 140 ms`).
  - [ ] Backend FastAPI Docker có HTTPS trên **Render / Railway / VPS** (đã tạo sẵn cấu hình tự động `render.yaml`).
  - [ ] Web Next.js 14 trên **Vercel** kết nối tới Backend HTTPS.
- [ ] **Đóng gói & Nghiệm thu Bảo vệ:**
  - [ ] Xuất bản cài đặt **`SmartGuard-release.apk`** ký số (trỏ về API HTTPS) và phát hành trên GitHub Releases.
  - [ ] Kiểm thử thực tế với **2 máy Android thật + SIM phụ** (gọi đến -> hiện cảnh báo đỏ `< 500 ms` -> máy người bảo hộ nổ thông báo SOS `< 1 giây`).
  - [ ] Quay **Video Demo** 3 luồng nghiệp vụ trọng tâm và hoàn thiện slide thuyết trình bảo vệ đồ án.
