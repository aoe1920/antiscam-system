# SmartGuard – tiện ích trình duyệt

Tiện ích cho Chrome / Edge (Manifest V3). Mỗi khi mở một trang, tiện ích hỏi `POST /api/v1/verify/url` xem tên miền đó có phải lừa đảo không:

- **Nguy hiểm**: chuyển sang trang cảnh báo, kèm hai nút "Rời khỏi trang" và "Tôi hiểu rủi ro, vẫn mở trang".
- **Cần cẩn trọng**: icon hiện dấu `?`.
- **Bình thường**: không làm gì. Bấm vào icon để xem kết quả của trang đang mở.

## Quyền riêng tư

- Chỉ gửi **tên miền** (ví dụ `shop.example.vn`), không gửi đường dẫn, tham số hay nội dung trang.
- Không kiểm tra các trang nội bộ (`localhost`, `chrome://`, `file://`) và một số trang phổ biến (Google, YouTube, Facebook, Zalo, cổng `gov.vn`…).
- Kết quả được lưu trong máy: trang an toàn 12 giờ, cần cẩn trọng 6 giờ, nguy hiểm 24 giờ. Lựa chọn "vẫn mở trang" chỉ giữ đến khi tắt trình duyệt.

## Cài để chạy thử

```bash
cd web
npm install
npm run ext:build
```

1. Mở `chrome://extensions` (hoặc `edge://extensions`).
2. Bật **Developer mode**.
3. Bấm **Load unpacked**, chọn thư mục `web/extension`.

Sửa code xong thì chạy lại `npm run ext:build` rồi bấm nút tải lại của tiện ích trong `chrome://extensions`.

## Thử nhanh

Mở `https://vietcombank-xacthuc.top`. Tên miền này không có thật nên trình duyệt báo lỗi không tìm thấy trang, nhưng tiện ích vẫn chuyển sang trang cảnh báo "Giả mạo ngân hàng".

## Kiểm tra

```bash
npm test            # gồm cả test của tiện ích
npm run typecheck   # kiểm tra cả web và tiện ích
```
