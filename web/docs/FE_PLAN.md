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

## Kiểm tra trước mỗi commit

```bash
cd web
npm run lint
npm test
npm run build
```
