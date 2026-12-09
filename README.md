# SmartGuard — Hệ thống kiểm chứng và cảnh báo lừa đảo trực tuyến bằng đồ thị liên kết thực thể

[![CI](https://github.com/aoe1920/antiscam-system/actions/workflows/ci.yml/badge.svg)](https://github.com/aoe1920/antiscam-system/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Android](https://img.shields.io/badge/Android-8.0%2B%20(Kotlin)-3DDC84?logo=android&logoColor=white)](https://developer.android.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Neo4j](https://img.shields.io/badge/Neo4j-5-008CC1?logo=neo4j&logoColor=white)](https://neo4j.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Đồ án môn học **Nhập môn Công nghệ Phần mềm** (`24_31`) — Khoa Công nghệ Thông tin, Trường Đại học Khoa học Tự nhiên, ĐHQG-HCM.  
**Giảng viên hướng dẫn:** ThS. Ngô Ngọc Đăng Khoa • **Nhóm thực hiện:** Nhóm 03.

---

## 1. Tổng quan đề tài

SmartGuard là hệ thống phần mềm hỗ trợ kiểm chứng thông tin giao dịch và cảnh báo sớm hành vi lừa đảo trực tuyến tại Việt Nam, tập trung vào hai nhóm người dùng chính: sinh viên tìm phòng trọ hoặc việc làm bán thời gian, và người cao tuổi sử dụng điện thoại thông minh trong gia đình.

Thay vì chỉ tra cứu danh sách đen tĩnh theo từng định danh đơn lẻ (dễ bị vô hiệu khi đối tượng đổi SIM rác hoặc tạo tài khoản mạng xã hội mới), hệ thống kết hợp dữ liệu giao dịch trên **PostgreSQL 16** với đồ thị liên kết thực thể trên **Neo4j 5** để truy vết mối quan hệ đa bước giữa số điện thoại, số tài khoản ngân hàng thụ hưởng, tên miền, tài khoản mạng xã hội và mã băm hình ảnh (`pHash`).

---

## 2. Kiến trúc hệ thống

![Kiến trúc phân tầng hệ thống SmartGuard](docs/img/layers.png)

Hệ thống chia thành 4 phân hệ chức năng và vận hành trên hai nhánh xử lý tách biệt theo yêu cầu thời gian phản hồi:

1. **Nhánh xử lý nhanh (Fast-Path, mục tiêu `< 500 ms`):** Phục vụ `CallScreeningService` và `NotificationListenerService` trên Android. Máy chủ chuẩn hóa định danh, tra cứu nhanh dữ liệu vi phạm và truy vấn đường đi ngắn nhất tối đa 3 bước trên đồ thị Neo4j để hiển thị cảnh báo trước khi người dùng bắt máy hoặc chuyển tiền.
2. **Nhánh phân tích sâu (Deep-Path):** Phục vụ cổng kiểm chứng đa phương thức trên Web. Đầu vào đi qua chuỗi bộ lọc gồm trích xuất thực thể tiếng Việt (SĐT, STK, URL, mạng xã hội), giải mã thanh toán VietQR chuẩn EMVCo Napas247, kiểm tra tên miền giả mạo (kho cục bộ kết hợp Google Safe Browsing), đối sánh mã băm tri giác ảnh 64-bit (`pHash`), phân loại 4 nhóm đòn thao túng tâm lý và sinh kịch bản giả định What-If tối thiểu 3 bước.

### Các phân hệ trong mã nguồn

| Phân hệ | Thành phần | Trách nhiệm chính |
| :--- | :--- | :--- |
| **Module A** | `backend/app/api/v1/endpoints/` (`auth`, `reports`, `disputes`, `sos`, `admin`) | Xác thực JWT, liên kết người bảo hộ gia đình hai chiều, chuyển phát SOS qua FCM, phát cảnh báo khu vực bán kính 3 km, tiếp nhận tố cáo kèm biên lai, xử lý khiếu nại chính chủ trong 48 giờ làm việc và ghi nhật ký kiểm toán. |
| **Module B** | `backend/app/services/` (`verification`, `scoring`, `graph`, `vision`, `nlp`, `url`) | Điều phối kiểm chứng hai nhánh, truy vấn Cypher `<= 3` bước trên Neo4j, giải mã VietQR, tính khoảng cách Hamming `pHash`, nhận diện đòn tâm lý, đồng bộ hai kho dữ liệu theo mẫu Outbox (`MERGE` luỹ đẳng). |
| **Module C** | `web/` (Next.js 14, TypeScript, Tailwind CSS, Cytoscape.js) | Cổng kiểm chứng đa phương thức, hiển thị dải cảnh báo đòn tâm lý độc lập với nhãn màu rủi ro, trực quan hóa mạng lưới liên kết thực thể, gửi tố cáo/khiếu nại và bảng điều khiển quản trị. |
| **Module D** | `mobile/` (Kotlin, Android 8.0+, Jetpack Compose, Retrofit, FCM) | Giám sát cuộc gọi số lạ ngoài danh bạ, chỉ bóc tách định danh thanh toán từ thông báo (không truyền nội dung hội thoại cá nhân về máy chủ), hiển thị cảnh báo đỏ và gửi/nhận tín hiệu khẩn cấp SOS. |

---

## 3. Quy tắc tính điểm tín nhiệm và phân tầng rủi ro

Điểm tín nhiệm $CS \in [0, 100]$ được tính qua quy trình 3 bước tại `ScoringService`:

**Bước 1 — Tổng hợp điểm phạt trọng số:**

$$P = w_g \cdot S_g + w_p \cdot S_p + w_s \cdot S_s + w_i \cdot S_i, \qquad CS = \max\left(0,\; 100 - \min(100, P)\right)$$

Mặc định trong bảng `system_configs`: $w_g = 0.40$ (liên kết đồ thị), $w_p = 0.25$ (thanh toán / nội dung), $w_s = 0.20$ (kịch bản / báo cáo cộng đồng), $w_i = 0.15$ (trùng lặp ảnh `pHash` với khoảng cách Hamming $d \le 10$), ràng buộc $\sum w = 1.00$.

**Bước 2 — Quy tắc sàn nhãn theo số đòn tâm lý:** Văn bản phát hiện 1 đòn tâm lý có mức tối thiểu là `CAUTION`; từ 2 đòn tâm lý trở lên (`URGENCY`, `DEPOSIT`, `COMMISSION`, `AUTHORITY`) có mức tối thiểu là `HIGH_RISK` (không tự động đẩy lên `CRITICAL`).

**Bước 3 — Quy tắc ghi đè đồ thị:** Định danh có đường đi nối tới báo cáo vi phạm đã duyệt (`status = 'APPROVED'`) trong phạm vi tối đa 3 bước trên Neo4j luôn bị ghi đè mức `CRITICAL` và bật cờ `trigger_sos = true`.

| Khoảng điểm ($CS$) | Nhãn rủi ro | Hành vi hệ thống |
| :---: | :---: | :--- |
| `80.0 – 100.0` | `SAFE` | Không ghi nhận liên kết vi phạm hoặc dấu hiệu bất thường. |
| `50.0 – 79.9` | `CAUTION` | Nhắc người dùng kiểm tra kỹ danh tính và thông tin thụ hưởng trước khi giao dịch. |
| `25.0 – 49.9` | `HIGH_RISK` | Cảnh báo rủi ro cao, hiển thị cây phân rã điểm phạt và kịch bản What-If. |
| `0.0 – 24.9` | `CRITICAL` | Hiển thị biểu ngữ cảnh báo đỏ trên Android (không tự ý ngắt cuộc gọi) và kích hoạt SOS tới người bảo hộ. |

---

## 4. Công nghệ và hạ tầng triển khai

| Tầng | Công nghệ sử dụng |
| :--- | :--- |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0, `psycopg` / `asyncpg`, `neo4j` driver |
| **Cơ sở dữ liệu** | PostgreSQL 16 (19 bảng chuẩn 3NF trên Supabase), Supabase Storage (`evidence`), Neo4j 5 (AuraDB) |
| **Xử lý AI & Thị giác** | Gemini Flash-Lite (xoay vòng khóa đa project, fallback về mẫu quy tắc cục bộ), `imagehash` / Pillow (`pHash` 64-bit), `pyzbar`, Google Safe Browsing API v4 |
| **Web Frontend** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Cytoscape.js, Axios |
| **Mobile Android** | Kotlin, Android SDK 26+ (Android 8.0+), Jetpack Compose, Retrofit, OkHttp, Firebase Cloud Messaging HTTP v1, ML Kit Barcode Scanning |
| **CI/CD & Đóng gói** | GitHub Actions (`pytest` + `next build`), Docker Compose, Render Blueprint (`render.yaml`), Vercel |

---

## 5. Cấu trúc thư mục

```text
antiscam-system/
├── .github/
│   ├── workflows/ci.yml          # Pipeline kiểm thử tự động Backend (pytest) & Web (next build)
│   ├── CODEOWNERS                # Phân quyền rà soát mã nguồn theo phân hệ
│   └── PULL_REQUEST_TEMPLATE.md  # Mẫu kiểm tra trước khi hợp nhất nhánh
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/     # REST routers: auth, verification, graph, reports, disputes, sos, admin
│   │   ├── core/                 # Cấu hình (.env), kết nối Neo4j/SQLAlchemy, JWT security, SupabasePgStore
│   │   ├── models/               # Định nghĩa 19 thực thể dữ liệu tương ứng lược đồ PostgreSQL
│   │   ├── schemas/              # Hợp đồng dữ liệu đầu vào/đầu ra Pydantic v2
│   │   ├── services/             # Lớp dịch vụ, chiến lược phân loại và adapter dịch vụ ngoài
│   │   └── main.py               # Khởi tạo ứng dụng FastAPI, CORS và middleware đo độ trễ
│   ├── init-db/01-init.sql       # Lược đồ DDL 19 bảng PostgreSQL, chỉ mục và cấu hình mặc định
│   ├── tests/                    # 49 ca kiểm thử đơn vị và tích hợp (chạy độc lập không cần Docker)
│   ├── Dockerfile                # Đóng gói container dịch vụ máy chủ
│   └── requirements.txt          # Danh sách thư viện Python
├── web/
│   ├── src/app/                  # Các trang Next.js: Kiểm chứng (/), Tố cáo & Khiếu nại (/report), Quản trị (/admin)
│   ├── src/components/           # EntityGraphCanvas (Cytoscape.js), TacticWarningBanner
│   ├── src/lib/api.ts            # Trình khách HTTP giao tiếp Backend API
│   └── package.json              # Cấu hình thư viện giao diện Web
├── mobile/
│   ├── app/src/main/java/.../    # CallScreeningService, NotificationListenerService, FcmService, Compose UI
│   ├── app/src/main/AndroidManifest.xml
│   └── build.gradle.kts          # Cấu hình Gradle cho dự án Android Kotlin
├── scripts/
│   ├── init_supabase.py          # Khởi tạo tự động 19 bảng và dữ liệu danh mục lên Supabase
│   └── seed_data.py              # Nạp tập đồ thị mẫu 1.150 nút lên Neo4j và đo độ trễ 3 bước
├── docs/                         # Hồ sơ PA01–PA04, hợp đồng API, kế hoạch phân công và checklist tiến độ
├── docker-compose.yml            # Môi trường phát triển cục bộ (FastAPI + PostgreSQL 16 + Neo4j 5.18)
└── render.yaml                   # Cấu hình triển khai dịch vụ máy chủ trên Render
```

---

## 6. Hướng dẫn cài đặt và chạy kiểm thử

### 6.1. Chuẩn bị biến môi trường

Sao chép tệp mẫu và điền thông tin kết nối cơ sở dữ liệu cùng khóa dịch vụ ngoài (xem chi tiết các biến trong `.env.example`):

```bash
cp .env.example .env
```

Nếu sử dụng Firebase cho tính năng SOS đẩy thông báo thật, đặt tệp khóa dịch vụ máy chủ tại `backend/app/core/firebase-service-account.json` và tệp cấu hình Android tại `mobile/app/google-services.json` (cả hai đường dẫn đã được loại trừ trong `.gitignore`).

### 6.2. Khởi chạy Backend API

**Cách 1 — Chạy trực tiếp với Python 3.11+ (kết nối Cloud DB hoặc chạy chế độ in-memory fallback):**

```bash
pip install -r backend/requirements.txt

# (Tùy chọn) Khởi tạo 19 bảng trên PostgreSQL/Supabase và nạp 1.150 nút lên Neo4j
python scripts/init_supabase.py
python scripts/seed_data.py

# Khởi động máy chủ phát triển tại http://localhost:8000 (Swagger UI: /docs)
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Cách 2 — Chạy trọn bộ bằng Docker Compose:**

```bash
docker compose up -d --build
docker compose exec backend python scripts/seed_data.py
```

### 6.3. Khởi chạy Web Frontend (`web/`)

```bash
cd web
npm install
npm run dev
```

Giao diện Web chạy mặc định tại `http://localhost:3000` và gọi về `NEXT_PUBLIC_API_URL` (`http://localhost:8000/api/v1`).

### 6.4. Biên dịch ứng dụng Android (`mobile/`)

Mở thư mục `mobile/` bằng **Android Studio** (JDK 17, Android SDK 34), chỉnh hằng số `API_BASE_URL` trong `mobile/app/build.gradle.kts` trỏ tới địa chỉ máy chủ Backend, sau đó biên dịch và cài đặt lên thiết bị chạy Android 8.0 trở lên.

### 6.5. Chạy bộ kiểm thử tự động

Bộ kiểm thử Backend gồm 49 ca kiểm thử đơn vị và tích hợp (tự động chuyển sang kho dữ liệu giả lập trong bộ nhớ để thực thi độc lập dưới 3 giây mà không làm thay đổi dữ liệu trên Cloud DB):

```bash
python -m pytest backend/tests/ -v
```

Kiểm tra biên dịch sản xuất cho giao diện Web:

```bash
cd web && npm run build
```

---

## 7. Tài liệu kỹ thuật

| Tài liệu | Nội dung |
| :--- | :--- |
| [docs/PA01_PROPOSAL.md](docs/PA01_PROPOSAL.md) | Đề cương đề tài, khảo sát hiện trạng, phạm vi hệ thống và lộ trình 12 tuần |
| [docs/PA02_ANALYSIS.md](docs/PA02_ANALYSIS.md) | Đặc tả yêu cầu phần mềm (SRS), sơ đồ ngữ cảnh, Use Case và giao diện khung dây |
| [docs/PA03_DESIGN.md](docs/PA03_DESIGN.md) | Thiết kế kiến trúc, mô hình EER, sơ đồ lớp/tuần tự, đặc tả 19 bảng PostgreSQL và đồ thị Neo4j |
| [docs/PA04_TEST_REPORT.md](docs/PA04_TEST_REPORT.md) | Kế hoạch kiểm thử, danh mục 34 ca kiểm thử hệ thống và kết quả thực thi chi tiết |
| [docs/API_CONTRACT.md](docs/API_CONTRACT.md) | Đặc tả giao thức REST JSON giữa Backend, Web Frontend và Android |
| [docs/SPRINT_GUIDE.md](docs/SPRINT_GUIDE.md) | Phân chia đầu việc chi tiết theo giai đoạn và quy ước làm việc trên Git |
| [docs/PROJECT_CHECKLIST.md](docs/PROJECT_CHECKLIST.md) | Bảng theo dõi tiến độ hoàn thành từng hạng mục đến khi nghiệm thu |

---

## 8. Thành viên thực hiện

| MSSV | Họ và tên | Vai trò | Phụ trách chính |
| :---: | :--- | :--- | :--- |
| `24120149` | Đặng Quang Tiến | Nhóm trưởng / Backend & Core | Kiến trúc hệ thống, REST API, PostgreSQL, Neo4j và tích hợp dịch vụ lõi |
| `24120334` | Hoàng Khang | Mobile Developer | Ứng dụng Android Kotlin (`CallScreeningService`, `NotificationListenerService`, SOS) |
| `24120397` | Trương Bảo Nguyên | Frontend Developer | Ứng dụng Web Next.js 14, trực quan hóa đồ thị Cytoscape.js và trang quản trị |
| `24120425` | Sỉn Thăng Quyền | QA & Data / DevOps | Dữ liệu kiểm thử, kiểm thử tích hợp hệ thống và đóng gói tư liệu nghiệm thu |

---

## Giấy phép

Dự án được phát hành theo giấy phép [MIT License](LICENSE).
