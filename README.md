# SmartGuard

[![CI](https://github.com/aoe1920/antiscam-system/actions/workflows/ci.yml/badge.svg)](https://github.com/aoe1920/antiscam-system/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Android](https://img.shields.io/badge/Android-8.0%2B%20Kotlin-3DDC84?logo=android&logoColor=white)](https://developer.android.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Neo4j](https://img.shields.io/badge/Neo4j-5-008CC1?logo=neo4j&logoColor=white)](https://neo4j.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

- **Đề tài:** Hệ thống kiểm chứng và cảnh báo lừa đảo trực tuyến bằng đồ thị liên kết thực thể
- **Môn học:** Nhập môn Công nghệ Phần mềm — Lớp `24_31`
- **Trường:** Khoa Công nghệ Thông tin, Trường Đại học Khoa học Tự nhiên, ĐHQG-HCM
- **Giảng viên hướng dẫn:** ThS. Ngô Ngọc Đăng Khoa
- **Nhóm thực hiện:** Nhóm 03
- **Web Production:** https://antiscam-system.vercel.app
- **API Production:** https://smartguard-hcmus-api.onrender.com/api/v1
- **Release Android:** https://github.com/aoe1920/antiscam-system/releases/latest

---

## 1. Tổng quan đề tài

SmartGuard là hệ thống phần mềm hỗ trợ kiểm chứng thông tin giao dịch và cảnh báo sớm hành vi lừa đảo trực tuyến tại Việt Nam, tập trung vào hai nhóm người dùng chính: sinh viên tìm phòng trọ hoặc việc làm bán thời gian, và người cao tuổi sử dụng điện thoại thông minh trong gia đình.

Thay vì chỉ tra cứu danh sách đen tĩnh theo từng định danh đơn lẻ, hệ thống kết hợp dữ liệu giao dịch trên **PostgreSQL 16** với đồ thị liên kết thực thể trên **Neo4j 5** để truy vết mối quan hệ đa bước giữa số điện thoại, số tài khoản ngân hàng thụ hưởng, tên miền, tài khoản mạng xã hội và mã băm hình ảnh `pHash`.

---

## 2. Kiến trúc hệ thống

![Kiến trúc phân tầng hệ thống SmartGuard](docs/img/layers.png)

Hệ thống chia thành 4 phân hệ chức năng và vận hành trên hai nhánh xử lý tách biệt theo yêu cầu thời gian phản hồi:

1. **Nhánh xử lý nhanh Fast-Path:** Phục vụ `CallScreeningService` và `NotificationListenerService` trên Android với bộ đệm tra cứu nóng `HotLookupCache` và hồ kết nối `PgConnectionPool` cho thời gian xử lý dưới `100 ms`. Máy chủ chuẩn hóa định danh, tra cứu nhanh dữ liệu vi phạm và truy vấn đường đi ngắn nhất tối đa 3 bước trên đồ thị Neo4j để hiển thị cảnh báo trước khi người dùng bắt máy hoặc chuyển tiền.
2. **Nhánh phân tích sâu Deep-Path:** Phục vụ cổng kiểm chứng đa phương thức trên Web. Đầu vào đi qua chuỗi bộ lọc gồm trích xuất thực thể tiếng Việt, giải mã thanh toán VietQR chuẩn EMVCo Napas247 kèm kiểm tra `CRC-16`, phát hiện tên miền giả mạo qua IDN homograph, khoảng cách chỉnh sửa Damerau-Levenshtein và Google Safe Browsing, kiểm định biên lai chuyển khoản bằng ELA và `pHash` 64-bit, phân tích ghi âm giọng nói tiếng Việt, kết hợp bộ quy tắc 4 nhóm đòn thao túng tâm lý với mô hình học máy tiếng Việt `TF-IDF + Multinomial NB` và sinh kịch bản giả định What-If tối thiểu 3 bước.

### Các phân hệ trong mã nguồn

| Phân hệ | Thành phần | Trách nhiệm chính |
| :--- | :--- | :--- |
| **Module A** | `backend/app/api/v1/endpoints/` | Xác thực JWT, giới hạn tần suất theo IP, liên kết người bảo hộ gia đình hai chiều, chuyển phát SOS qua FCM, phát cảnh báo khu vực bán kính 3 km, tính điểm uy tín người tố cáo, chống đánh phá dữ liệu, tự động xác minh khiếu nại chính chủ và ghi nhật ký kiểm toán. |
| **Module B** | `backend/app/services/` và `backend/app/core/runtime_infra.py` | Điều phối kiểm chứng hai nhánh, truy vấn Cypher tối đa 3 bước trên Neo4j, phát hiện homograph/typosquatting, phân loại văn bản học máy tiếng Việt, kiểm định biên lai ELA, phân tích âm thanh cuộc gọi, đồng bộ nguồn đe dọa tự động hàng ngày và đồng bộ Outbox luỹ đẳng. |
| **Module C** | `web/` | Giao diện Next.js 14 theo ngôn ngữ thiết kế Liquid Water gồm trang tổng quan, cổng kiểm chứng đa phương thức, trực quan hóa đồ thị Cytoscape.js, đăng nhập phân quyền JWT, gửi tố cáo/khiếu nại và bảng điều khiển quản trị. |
| **Module D** | `mobile/` | Ứng dụng Android Kotlin giám sát cuộc gọi số lạ ngoài danh bạ, chỉ bóc tách định danh thanh toán từ thông báo mà không truyền nội dung hội thoại cá nhân về máy chủ, quét VietQR bằng CameraX ML Kit, hiển thị cảnh báo đỏ và gửi/nhận tín hiệu SOS. |

---

## 3. Quy tắc tính điểm tín nhiệm và phân tầng rủi ro

Điểm tín nhiệm $CS \in [0, 100]$ được tính qua quy trình 3 bước tại `ScoringService`:

**Bước 1 — Tổng hợp điểm phạt trọng số:**

$$P = w_g \cdot S_g + w_p \cdot S_p + w_s \cdot S_s + w_i \cdot S_i, \qquad CS = \max\left(0,\; 100 - \min(100, P)\right)$$

Mặc định trong bảng `system_configs`: $w_g = 0.40$ cho liên kết đồ thị, $w_p = 0.25$ cho thanh toán và nội dung, $w_s = 0.20$ cho kịch bản và báo cáo cộng đồng, $w_i = 0.15$ cho trùng lặp ảnh `pHash` với khoảng cách Hamming $d \le 10$, ràng buộc $\sum w = 1.00$.

**Bước 2 — Quy tắc sàn nhãn theo số đòn tâm lý:** Văn bản phát hiện 1 đòn tâm lý có mức tối thiểu là `CAUTION`; từ 2 đòn tâm lý trở lên gồm `URGENCY`, `DEPOSIT`, `COMMISSION`, `AUTHORITY` có mức tối thiểu là `HIGH_RISK`.

**Bước 3 — Quy tắc ghi đè đồ thị:** Định danh có đường đi nối tới báo cáo vi phạm đã duyệt trong phạm vi tối đa 3 bước trên Neo4j luôn bị ghi đè mức `CRITICAL` và bật cờ `trigger_sos = true`.

| Khoảng điểm ($CS$) | Nhãn rủi ro | Hành vi hệ thống |
| :---: | :---: | :--- |
| `80.0 – 100.0` | `SAFE` | Không ghi nhận liên kết vi phạm hoặc dấu hiệu bất thường. |
| `50.0 – 79.9` | `CAUTION` | Nhắc người dùng kiểm tra kỹ danh tính và thông tin thụ hưởng trước khi giao dịch. |
| `25.0 – 49.9` | `HIGH_RISK` | Cảnh báo rủi ro cao, hiển thị cây phân rã điểm phạt và kịch bản What-If. |
| **0.0 – 24.9** | `CRITICAL` | Hiển thị biểu ngữ cảnh báo đỏ trên Android mà không tự ý ngắt cuộc gọi và kích hoạt SOS tới người bảo hộ. |

---

## 4. Công nghệ và hạ tầng triển khai

| Tầng | Công nghệ sử dụng |
| :--- | :--- |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0, `psycopg` Connection Pool, `neo4j` driver, In-Memory/Redis Hot Cache |
| **Cơ sở dữ liệu** | PostgreSQL 16 gồm 19 bảng chuẩn 3NF trên Supabase, Supabase Storage `evidence`, Neo4j 5 trên AuraDB |
| **Xử lý AI & Thị giác** | Mô hình học máy tiếng Việt `TF-IDF + Multinomial NB`, Gemini Multimodal Audio/Vision xoay vòng đa khóa, `imagehash` / Pillow ELA, `pyzbar` + OpenCV, Google Safe Browsing API v4 |
| **Web Frontend** | Next.js 14 App Router, React 18, TypeScript, Tailwind CSS, Cytoscape.js, Axios, Vitest |
| **Mobile Android** | Kotlin, Android 8.0+, Jetpack Compose, Retrofit, OkHttp, Firebase Cloud Messaging HTTP v1, CameraX ML Kit |
| **CI/CD & Bảo mật** | GitHub Actions CI, Mobile APK Pipeline, Daily Threat Feed Cron, OWASP Security Headers, Sliding-Window Rate Limiter, Render, Vercel |

---

## 5. Cấu trúc thư mục

```text
antiscam-system/
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                — Kiểm thử tự động Backend và Web
│   │   ├── mobile.yml            — Kiểm thử, lint và đóng gói APK Android
│   │   └── threat-sync.yml       — Tác vụ định kỳ hàng ngày đồng bộ tên miền độc hại
│   ├── CODEOWNERS
│   └── PULL_REQUEST_TEMPLATE.md
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/     — REST routers: auth, verification, graph, reports, disputes, sos, admin
│   │   ├── core/                 — Cấu hình, kết nối Neo4j/PostgreSQL, bảo mật JWT, hồ kết nối, bộ đệm nóng, giới hạn tần suất
│   │   ├── models/               — 19 thực thể dữ liệu tương ứng lược đồ PostgreSQL 3NF
│   │   ├── schemas/              — Hợp đồng dữ liệu Pydantic v2
│   │   ├── services/             — Lớp nghiệp vụ kiểm chứng, đồ thị, NLP, ML tiếng Việt, URL homograph, âm thanh, thị giác ELA, uy tín
│   │   └── main.py               — Khởi tạo FastAPI, CORS, tiêu đề bảo mật OWASP và đo độ trễ
│   ├── init-db/01-init.sql       — Lược đồ DDL 19 bảng PostgreSQL, chỉ mục và cấu hình mặc định
│   ├── tests/                    — 98 ca kiểm thử đơn vị và tích hợp Backend
│   ├── Dockerfile
│   └── requirements.txt
├── web/
│   ├── docs/                     — Đặc tả hệ thống thiết kế giao diện Liquid Water
│   ├── src/app/                  — Các tuyến Next.js: /, /verify, /report, /admin, /login
│   ├── src/components/           — Thành phần giao diện kính lỏng, đồ thị Cytoscape.js và bảng quản trị
│   ├── src/lib/                  — Trình khách API gắn Bearer JWT, quản lý phiên và xử lý dữ liệu kèm 376 ca kiểm thử Vitest
│   └── package.json
├── mobile/
│   ├── app/src/main/java/        — CallScreeningService, NotificationListenerService, FcmService, RedAlertOverlayManager, Compose UI
│   ├── app/src/test/java/        — Bộ kiểm thử đơn vị JUnit cho trích xuất định danh và chính sách rủi ro
│   └── build.gradle.kts
├── scripts/
│   ├── init_postgres.py          — Khởi tạo lược đồ 19 bảng và dữ liệu danh mục lên PostgreSQL / Supabase
│   ├── init_neo4j.py             — Khởi tạo ràng buộc duy nhất và chỉ mục đồ thị Neo4j
│   └── qa/                       — Bộ dữ liệu mẫu (samples/) và công cụ đánh giá NER, tactic, VietQR, pHash
├── docs/                         — Hồ sơ PA01–PA04, báo cáo NFR-2, đặc tả hợp đồng API và phân công công việc
├── docker-compose.yml
└── render.yaml
```

---

## 6. Hướng dẫn cài đặt và chạy kiểm thử

### 6.1. Chuẩn bị biến môi trường

Sao chép tệp mẫu và điền thông tin kết nối cơ sở dữ liệu cùng khóa dịch vụ ngoài theo `.env.example`:

```bash
cp .env.example .env
```

Khi sử dụng Firebase cho tính năng SOS đẩy thông báo thật, đặt tệp khóa dịch vụ máy chủ tại `backend/app/core/firebase-service-account.json` và tệp cấu hình Android tại `mobile/app/google-services.json`. Cả hai đường dẫn đã được loại trừ trong `.gitignore`.

### 6.2. Khởi chạy Backend API

**Chạy trực tiếp với Python 3.11+:**

```bash
pip install -r backend/requirements.txt
python scripts/init_postgres.py
python scripts/init_neo4j.py
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Chạy qua Docker Compose:**

```bash
docker compose up -d --build
docker compose exec backend python scripts/init_neo4j.py
```

### 6.3. Khởi chạy Web Frontend

```bash
cd web
npm install
npm run dev
```

Giao diện Web chạy mặc định tại `http://localhost:3000`.

### 6.4. Biên dịch ứng dụng Android

Mở thư mục `mobile/` bằng **Android Studio** với JDK 17 và Android SDK 34, đặt tệp `mobile/app/google-services.json`, đồng bộ Gradle và biên dịch lên thiết bị chạy Android 8.0 trở lên.

### 6.5. Chạy bộ kiểm thử tự động

Bộ kiểm thử Backend gồm **98 ca kiểm thử** đơn vị và tích hợp chạy độc lập dưới 3 giây mà không làm thay đổi dữ liệu trên Cloud DB:

```bash
python -m pytest backend/tests/ -v
```

Bộ kiểm thử và biên dịch sản xuất cho giao diện Web gồm **376 ca kiểm thử** Vitest:

```bash
cd web
npm run lint
npm run typecheck
npm test
npm run build
```

---

## 7. Tài liệu kỹ thuật

| Tài liệu | Nội dung |
| :--- | :--- |
| [docs/PA01_PROPOSAL.md](docs/PA01_PROPOSAL.md) | Đề cương đề tài, khảo sát hiện trạng, phạm vi hệ thống và lộ trình 12 tuần |
| [docs/PA02_ANALYSIS.md](docs/PA02_ANALYSIS.md) | Đặc tả yêu cầu phần mềm, sơ đồ ngữ cảnh, Use Case và giao diện khung dây |
| [docs/PA03_DESIGN.md](docs/PA03_DESIGN.md) | Thiết kế kiến trúc, mô hình EER, sơ đồ lớp/tuần tự, đặc tả 19 bảng PostgreSQL và đồ thị Neo4j |
| [docs/PA04_TEST_REPORT.md](docs/PA04_TEST_REPORT.md) | Kế hoạch kiểm thử, danh mục 34 ca kiểm thử hệ thống và kết quả thực thi chi tiết |
| [docs/NFR2_ACCURACY_REPORT.md](docs/NFR2_ACCURACY_REPORT.md) | Báo cáo đo thực tế độ chính xác NER, tactic, VietQR, QR-image, pHash và đồng bộ Neo4j |
| [docs/API_CONTRACT.md](docs/API_CONTRACT.md) | Đặc tả giao thức REST JSON giữa Backend, Web Frontend và Android |
| [docs/SPRINT_GUIDE.md](docs/SPRINT_GUIDE.md) | Phân công công việc chi tiết và quy tắc làm việc nhóm trên Git |
| [backend/README.md](backend/README.md) | Hướng dẫn cài đặt, cấu trúc mã nguồn và kiểm thử Backend API |
| [web/README.md](web/README.md) | Hướng dẫn chạy, các tuyến chức năng và kiểm thử Web Frontend |
| [mobile/README.md](mobile/README.md) | Kiến trúc dịch vụ Android, cấu trúc dự án và hướng dẫn biên dịch APK |
| [scripts/qa/README.md](scripts/qa/README.md) | Hướng dẫn chạy công cụ kiểm tra dataset và đánh giá chất lượng QA |

---

## 8. Thành viên thực hiện

| MSSV | Họ và tên | Vai trò | Phụ trách chính |
| :---: | :--- | :--- | :--- |
| `24120149` | Đặng Quang Tiến | Backend & Cloud | Kiến trúc hệ thống, REST API, bảo mật, PostgreSQL, Neo4j và tích hợp dịch vụ lõi |
| `24120334` | Hoàng Khang | Frontend Developer | Ứng dụng Web Next.js 14, trực quan hóa đồ thị Cytoscape.js và trang quản trị |
| `24120397` | Trương Bảo Nguyên | Mobile Developer | Ứng dụng Android Kotlin, lọc cuộc gọi, giám sát thông báo và SOS gia đình |
| `24120425` | Sỉn Thăng Quyền | QA & Data | Bộ dữ liệu kiểm thử thực tế, kiểm thử nghiệm thu toàn trình và tư liệu báo cáo |

---

## Giấy phép

Dự án được phát hành theo giấy phép [MIT License](LICENSE).
