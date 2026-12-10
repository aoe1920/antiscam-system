# Web Frontend (Next.js 14)

Giao diện người dùng và bảng điều khiển quản trị trên nền tảng Web (Module C) của hệ thống **SmartGuard**.

---

## 1. Công nghệ sử dụng
- **Framework:** Next.js 14 (App Router, React 18, TypeScript)
- **CSS:** Tailwind CSS
- **Thư viện đồ thị:** Cytoscape.js (trực quan hóa mạng lưới liên kết thực thể tối đa 3 bước)
- **Giao tiếp API:** Axios (`web/src/lib/api.ts`)

---

## 2. Hướng dẫn khởi chạy cục bộ

```bash
cd web
npm install
```

*(Tùy chọn)* Tạo tệp `web/.env.local` để trỏ về máy chủ cục bộ nếu không dùng server Cloud mặc định (`https://smartguard-hcmus-api.onrender.com/api/v1`):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
```

Chạy máy chủ phát triển hoặc kiểm tra build sản xuất:

```bash
npm run dev
# Kiểm tra build TypeScript/SSR:
npm run build
```

Truy cập ứng dụng tại `http://localhost:3000`.

---

## 3. Các trang chức năng
- `/` (`src/app/page.tsx`): Cổng kiểm chứng đa phương thức (văn bản, URL, VietQR, ảnh `pHash`), dải cảnh báo đòn tâm lý độc lập (`TacticWarningBanner`), cây phân rã 4 điểm phạt, kịch bản What-If, đồ thị liên kết `Cytoscape.js` (`EntityGraphCanvas`), lịch sử tra cứu và cảnh báo khu vực 3 km.
- `/report` (`src/app/report/page.tsx`): Biểu mẫu gửi báo cáo tố cáo kèm ảnh biên lai chuyển khoản (`FR-5.1`) và biểu mẫu khiếu nại chính chủ 48 giờ làm việc (`FR-5.3`).
- `/admin` (`src/app/admin/page.tsx`): Bảng điều khiển quản trị kiểm duyệt báo cáo + đồng bộ Outbox Neo4j, xử lý khiếu nại, hiệu chỉnh bộ trọng số rủi ro và xem nhật ký kiểm toán.
- `/login` *(đang hoàn thiện ở nhánh `feature/web-*`)*: Đăng nhập / Đăng ký JWT và phân quyền hiển thị menu quản trị theo vai trò.
