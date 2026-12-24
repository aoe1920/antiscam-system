# Web Frontend — Next.js 14

Giao diện người dùng và bảng điều khiển quản trị trên nền tảng Web thuộc Module C của hệ thống **SmartGuard**, xây dựng theo hệ thống thiết kế [Liquid Water](docs/DESIGN_SYSTEM_LIQUID_WATER.md).

---

## 1. Công nghệ sử dụng

- **Framework:** Next.js 14 App Router, React 18, TypeScript
- **Giao diện & Đồ thị:** Tailwind CSS, Lucide Icons, Cytoscape.js
- **Giao tiếp API & Phiên đăng nhập:** Axios tự động gắn Bearer JWT qua `src/lib/api.ts` và `src/lib/auth.ts`
- **Kiểm thử tự động:** Vitest, Testing Library và `vitest-axe` kiểm định trợ năng WCAG

---

## 2. Khởi chạy và kiểm thử cục bộ

```bash
cd web
npm install
npm run dev
```

Mặc định giao diện gọi tới máy chủ Render production (`https://smartguard-hcmus-api.onrender.com/api/v1`). Khi cần trỏ về máy chủ cục bộ, tạo tệp `web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
```

Chạy kiểm tra chất lượng mã nguồn, **376 ca kiểm thử** Vitest và biên dịch sản xuất:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

---

## 3. Các tuyến chức năng

- `/` (`src/app/page.tsx`): Trang tổng quan hiển thị vòng sáng bản tin cảnh báo, thống kê lịch sử kiểm chứng và lối tắt thao tác nhanh.
- `/verify` (`src/app/verify/page.tsx`): Cổng kiểm chứng đa phương thức hỗ trợ văn bản, số điện thoại, số tài khoản, đường dẫn URL, mã VietQR và ảnh bằng chứng; hiển thị điểm tín nhiệm, phân rã 4 thành phần điểm phạt, kịch bản What-If và đồ thị liên kết `Cytoscape.js`.
- `/report` (`src/app/report/page.tsx`): Quy trình 3 bước gửi báo cáo tố cáo kèm ảnh biên lai và biểu mẫu khiếu nại chính chủ 48 giờ làm việc.
- `/login` (`src/app/login/page.tsx`): Đăng nhập và đăng ký tài khoản kết nối cơ sở dữ liệu thật, lưu phiên JWT an toàn, đồng bộ đa tab và kiểm soát chuyển hướng nội bộ.
- `/admin` (`src/app/admin/page.tsx`): Bảng điều khiển dành riêng cho quản trị viên để duyệt báo cáo, đồng bộ Outbox Neo4j, giải quyết khiếu nại, hiệu chỉnh trọng số rủi ro và tra cứu nhật ký kiểm toán.
