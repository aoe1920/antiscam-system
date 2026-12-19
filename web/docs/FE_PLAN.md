# Kế hoạch triển khai FE Web: Liquid Water

> Nhánh làm việc: `feature/web-liquid-water` (tách từ `main`, không push thẳng `main`).
> Thiết kế: [DESIGN_SYSTEM_LIQUID_WATER.md](DESIGN_SYSTEM_LIQUID_WATER.md). Trang duyệt vật liệu đã chốt: https://claude.ai/artifact/UCgGrBQr95A555wgai2n1t

## Nguyên tắc làm việc

- Mỗi bước bên dưới là một commit riêng. Một bước chỉ được commit sau khi `npm run lint`, `npm test` và `npm run build` trong `web/` đều qua. Commit xong thì push lên nhánh.
- Test là test thật:
  - Test kiểm tra hành vi và logic có thể sai (tính toán, chuyển trạng thái, ánh xạ dữ liệu API, bàn phím, focus).
  - Không viết test chỉ để tăng số lượng.
  - Khi test bắt được lỗi, sửa mã nguồn chứ không sửa test cho khớp.
- Không đổi hợp đồng API của backend. Chỗ nào backend chưa có dữ liệu thì dùng dữ liệu mẫu đặt trong `src/lib/`, có ghi chú rõ để thay sau.
- Thư mục `work/` ở gốc repo không thuộc phạm vi này, không commit.

## Hiện trạng

| Hạng mục | Tình trạng |
| :--- | :--- |
| Trang | `/` (kiểm chứng), `/report`, `/admin`: giao diện Tailwind sáng, chưa theo thiết kế mới |
| API client | `src/lib/api.ts`: verify, graph, alerts, history |
| Test | Chưa có |
| Dữ liệu thiếu ở backend | Chưa có API tin cảnh báo, chưa có API thống kê theo ngày. Tạm tính thống kê từ `/verify/history`, tin cảnh báo để trong `src/lib/news.ts` |

## Các bước

| # | Bước | Đầu ra chính | Test |
| :---: | :--- | :--- | :--- |
| 0 | Kế hoạch và tài liệu thiết kế | `web/docs/*.md` | Không có |
| 1 | Nền móng | Vitest, Testing Library; font Fraunces và Plus Jakarta Sans qua `next/font`; token Tailwind; vật liệu trong `globals.css` (`.glass`, `.gpill`, `.gfab`, `.halo`, `.face`, `.newscard`); ảnh nền và `CREDITS.md`; xử lý giảm chuyển động và giảm trong suốt | Kiểm tra cấu hình chạy được |
| 2 | Hiệu ứng nước | `src/lib/water.ts` (giới hạn vệt nước, kích thước sóng); `WaterFx` gắn sự kiện toàn cục cho `[data-drop]` và `[data-trail]` | Logic giới hạn và kích thước; tôn trọng `prefers-reduced-motion`; không chạy với phần tử bị vô hiệu |
| 3 | Khung ứng dụng | `AppShell`: nền, thanh trên (logo, `TabDock` có bọt kính trượt, chuông, tài khoản); chuyển trang kiểm chứng sang `/verify`, `/` thành Tổng quan | Tab đang chọn theo đường dẫn; điều hướng bằng bàn phím |
| 4 | Tổng quan | `OrbNews` (vành sáng, mặt tròn, bản tin tự chuyển kèm chấm); hàng `MetricFab`; hàng viên thao tác nhanh; `DetailSheet` | `useCarousel` (tự chuyển, tạm dừng, chọn chấm); `summarizeHistory` (đếm theo mức, tỉ lệ, dữ liệu rỗng hoặc sai); `DetailSheet` (Esc, trả focus) |
| 5 | Kiểm chứng | Trang `/verify` dùng API thật: ô nhập, giọt điểm đổi màu theo mức, nhãn, phân rã điểm phạt và What-If trong bảng chi tiết, đồ thị | Ánh xạ mức rủi ro sang màu và nhãn; xử lý lỗi API |
| 6 | Tố cáo và khiếu nại | `/report` theo 3 bước | Kiểm tra dữ liệu biểu mẫu |
| 7 | Quản trị | `/admin` kính dày cho bảng | Ánh xạ dữ liệu bảng |
| 8 | Hoàn thiện | Kiểm tra trợ năng, hiệu năng (tối đa 3 lớp kính chồng nhau), mở PR | Chạy toàn bộ |

## FE-1: Đăng nhập, lưu JWT và phân quyền giao diện

> Nhánh: `feature/web-auth`. Việc FE-1 trong `docs/SPRINT_GUIDE.md`.
> API: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`. Lỗi trả về dạng `{"detail": {"code", "message"}}`.
> Ở môi trường production, mọi API `/admin/*` bắt buộc Bearer token của tài khoản có vai trò `admin`.

| # | Bước | Đầu ra chính | Test |
| :---: | :--- | :--- | :--- |
| 1 | Phiên đăng nhập | `src/lib/auth.ts`: lưu và đọc phiên trong `localStorage` (kiểm tra cấu trúc, hết hạn theo `expires_in`), kiểm tra biểu mẫu đăng nhập và đăng ký, lọc tham số `next` chỉ cho đường dẫn nội bộ; gắn `Authorization: Bearer` vào `apiClient`, gặp 401 thì xóa phiên | Dữ liệu hỏng hoặc hết hạn bị bỏ; interceptor gắn và không gắn token; 401 xóa phiên; chặn `next` trỏ ra ngoài |
| 2 | Trang `/login` | Hai chế độ Đăng nhập và Đăng ký; đăng ký xong tự đăng nhập; chuyển về trang `next` | Gửi đúng dữ liệu, chuẩn hóa số điện thoại, hiển thị lỗi backend, focus ô lỗi đầu tiên |
| 3 | Phân quyền giao diện | Thanh trên: nút tài khoản và đăng xuất; tab và nút Quản trị chỉ hiện với `admin`; `/admin` chặn tài khoản không phải admin; truyền `user_id` khi kiểm chứng | Ẩn hiện theo vai trò, đăng xuất xóa phiên, `user_id` có trong request kiểm chứng |

## FE-2: Bản đồ cảnh báo 3 km và bổ sung trang Quản trị

> Nhánh: `feature/web-map-admin`, tách từ `feature/web-auth` vì các API `/admin/*` cần phiên admin của FE-1.
> API: `GET /alerts/nearby`, `GET/POST/PUT /admin/banks`, `POST /admin/users/{phone}/status`. Backend không có API liệt kê người dùng nên khóa tài khoản theo số điện thoại nhập vào.

| # | Bước | Đầu ra chính | Test |
| :---: | :--- | :--- | :--- |
| 1 | Bản đồ 3 km | `leaflet` + OpenStreetMap trên Tổng quan, hiện khi bật công tắc Cảnh báo 3 km: vòng tròn bán kính 3 km, ghim đỏ từng cảnh báo, danh sách chữ đi kèm; nút dùng vị trí hiện tại (chỉ hỏi quyền khi bấm). `src/lib/area.ts` dùng chung với chuông | Lọc dữ liệu cảnh báo hỏng; định dạng khoảng cách; bản đồ vẽ đúng tâm, bán kính, số ghim; công tắc tắt thì gỡ bản đồ; lỗi vị trí |
| 2 | Ngân hàng | Tab Ngân hàng trong `/admin`: tìm theo tên, mã, BIN; thêm, sửa; bật tắt hoạt động | Kiểm tra biểu mẫu (BIN, biểu thức STK hợp lệ); tìm kiếm; gửi đúng dữ liệu khi bật tắt |
| 3 | Tài khoản | Tab Tài khoản: mở khóa, khóa tạm có hạn, khóa vĩnh viễn theo số điện thoại, kèm lý do | Hạn khóa phải ở tương lai; lý do bắt buộc khi khóa; lỗi 404 |
| 4 | Bố cục | Rà soát giao diện máy tính và điện thoại cho các phần mới | axe; không tràn ngang ở 390 px |

## Kiểm tra trước mỗi commit

```bash
cd web
npm run lint
npm run typecheck
npm test
npm run build
```
