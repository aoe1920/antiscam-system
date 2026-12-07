# SMARTGUARD — ACTIONABLE SPRINT 1 GUIDE & TASK CHECKLIST

> **Dự án:** SmartGuard — Hệ thống kiểm chứng & cảnh báo lừa đảo trực tuyến  
> **Nhóm thực hiện:** Nhóm 03 — Lớp 24_31 (FIT, HCMUS)  
> **Kiến trúc:** FastAPI (Backend) • Android Kotlin (Mobile) • Next.js (Web) • Neo4j & PostgreSQL (DB)  
> **Trạng thái hiện tại (07/12/2026):** Lõi AI rule-based + `auth` đạt **29/29 Automated Tests PASSED** (trên nhánh `feature/auth-endpoints` / PR #15). `web/` mới có `package.json`, `mobile/` mới có `README.md`.

---

## 1. Kiến trúc & Quy tắc chống xung đột (Zero-Conflict Boundaries)

Để 4 thành viên làm song song trong 14 ngày không bị merge conflict:

| Thành viên | MSSV | Thư mục sở hữu độc quyền | Nhánh Git (`feature/...`) |
| :--- | :--- | :--- | :--- |
| **Đặng Quang Tiến** | `24120149` | `backend/app/` | `feature/backend-core` |
| **Hoàng Khang** | `24120334` | `mobile/` | `feature/mobile-app` |
| **Trương Bảo Nguyên** | `24120397` | `web/` | `feature/web-dashboard` |
| **Sỉn Thăng Quyền** | `24120425` | `scripts/`, `backend/tests/`, `.github/`, `docker-compose.yml` | `feature/qa-infra` |

**Luật cứng:**
1. **Không sửa chéo thư mục của người khác.** Nếu cần đổi JSON đầu vào/ra, cập nhật `docs/API_CONTRACT.md` và nhắn lên nhóm trước khi code.
2. **Không push thẳng vào `main`** (đã khóa bởi GitHub Ruleset). Mọi việc làm trên nhánh riêng -> tạo PR -> có **1 Approve** + CI xanh (`test-and-lint`) mới merge.
3. **File dùng chung (`README.md`, `docker-compose.yml`, `docs/API_CONTRACT.md`):** Chỉ `24120149` hoặc `24120425` sửa sau khi chốt với cả nhóm.

---

## 2. Lộ trình 3 Giai đoạn trong 14 ngày (07/12 – 21/12)

### Giai đoạn 1 (Ngày 1–3): Khai thông chốt chặn & Khởi tạo khung
*Mục tiêu: Gộp code Auth vào `main`, dựng xong khung Web/Mobile và chạy được DB local.*

- **Tiến (`24120149` - Backend):**
  - [ ] Merge PR #15 (`feature/auth-endpoints`) vào `main` (cần 1 bạn bấm Approve).
  - [ ] Sửa `POST /verify/image-phash` nhận file ảnh (`UploadFile`) khớp `API_CONTRACT.md`.
  - [ ] Public Swagger URL (`/docs`) hoặc hướng dẫn team chạy local `uvicorn`.
- **Nguyên (`24120397` - Web):**
  - [ ] Chạy `npm install` trong `web/`, dựng khung Next.js 14 App Router + Tailwind.
  - [ ] Tạo `src/lib/api.ts` và bộ dữ liệu Mock JSON đúng `API_CONTRACT.md` để code UI không cần chờ Backend.
- **Khang (`24120334` - Mobile):**
  - [ ] Tạo project Android Studio (Kotlin + Jetpack Compose, MinSDK 26, TargetSDK 34) trong `mobile/`.
  - [ ] Cài Retrofit/OkHttp + cấu hình `BaseUrl` trỏ về Backend/Mock.
- **Quyền (`24120425` - DevOps/QA):**
  - [ ] Chạy `docker compose up -d` kiểm tra Postgres (`01-init.sql`) và Neo4j; sửa lỗi port/command nếu có.
  - [ ] Mở rộng `scripts/seed_data.py` đủ dữ liệu demo (ít nhất 20 SĐT, 20 STK, 3 cụm đường dây lừa đảo).

### Giai đoạn 2 (Ngày 4–8): Xây dựng tính năng song song (Độc lập 100%)
*Mục tiêu: Backend hoàn thiện hết API; Web & Mobile xong toàn bộ giao diện chạy với Mock/Local API.*

- **Tiến (`24120149` - Backend):**
  - [ ] Code nốt 3 router còn thiếu: `GET /graph/entity-tree`, `POST /reports/submit`, `POST /sos/trigger` + `GET /alerts/nearby`.
  - [ ] Nối `GraphService` với Neo4j thật (giữ fallback in-memory khi tắt DB) và ORM Postgres tối thiểu cho `users`, `scam_reports`.
  - [ ] Bổ sung lớp AI/NLP mở rộng (Gemini API fallback hoặc từ điển đầy đủ) + tính pHash ảnh bằng `Pillow`/`imagehash`.
- **Nguyên (`24120397` - Web):**
  - [ ] Màn hình Login/Register (`/login`).
  - [ ] Màn hình Thẩm định bài đăng/QR/ảnh (`/verify`): hiển thị điểm tín nhiệm (0–100), phân rã điểm phạt và kịch bản What-If.
  - [ ] Màn hình Đồ thị Cytoscape.js (`/graph`): vẽ node SĐT, STK, Báo cáo lừa đảo và tương tác click xem chi tiết.
- **Khang (`24120334` - Mobile):**
  - [ ] Màn hình Login + Tra cứu nhanh SĐT/STK/QR.
  - [ ] Hiện thực `CallScreeningService` gọi `POST /api/v1/verify/entity` (< 500ms) và bật cảnh báo khi `CRITICAL`.
  - [ ] Hiện thực màn hình/nút kích hoạt SOS (`POST /sos/trigger`) và `NotificationListenerService` (Regex bắt STK/SĐT).
- **Quyền (`24120425` - DevOps/QA):**
  - [ ] Viết unit test cho các router mới (`/graph`, `/reports`, `/sos`) giữ CI luôn xanh 100%.
  - [ ] Chuẩn bị bộ ảnh test phòng trọ + mã VietQR mẫu cho cả nhóm test.

### Giai đoạn 3 (Ngày 9–14): Ghép nối End-to-End & Đóng băng Demo
*Mục tiêu: Cắt toàn bộ Mock ở Frontend, chạy luồng thật xuyên suốt Mobile -> Backend -> DB -> Web.*

- **Ngày 9–10 (Integration):** Web & Mobile bỏ Mock JSON, trỏ sang Backend thật, gắn `Authorization: Bearer <token>`, fix lỗi CORS & lệch field JSON.
- **Ngày 11–12 (Feature Freeze):** Không thêm tính năng mới. Chỉ fix bug hiển thị và độ trễ Fast-Path.
- **Ngày 13–14 (Demo Rehearsal):** Chạy thử trọn vẹn 1 kịch bản chuẩn (Cuộc gọi/tin nhắn lừa cọc trên Android -> Tra cứu ra mức `CRITICAL` -> Mở Web xem đồ thị Cytoscape -> Gửi tố cáo / SOS), quay video dự phòng.

---

## 3. Quy trình Push & Merge nhanh (3 bước)

```bash
git checkout main && git pull origin main
git checkout -b feature/<ten-phan-he>
# Code trong đúng thư mục của mình -> chạy test -> push
git add <thu-muc-cua-ban>/
git commit -m "feat(<scope>): <mo-ta-ngan>"
git push -u origin feature/<ten-phan-he>
```
Sau đó mở Pull Request trên GitHub và nhắn 1 thành viên khác vào **Approve** để merge.
