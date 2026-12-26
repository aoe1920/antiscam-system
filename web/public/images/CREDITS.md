# Nguồn tài nguyên hình ảnh

| Tệp | Mô tả | Tác giả và nguồn | Giấy phép |
| :--- | :--- | :--- | :--- |
| `bg-drop.jpg` | Ảnh giọt nước trên mặt nước xanh nhạt, kích thước 2400×1600 | ronymichaud — Pixabay ID 578897 | Pixabay Content License, sử dụng miễn phí cho mục đích học thuật và sản phẩm |
| `bg-lake.jpg` | Hồ nước trời sáng, kích thước 1440×1080, đang dùng làm nền | Hoàng Khang (Nhóm 03) tự tạo bằng công cụ AI cho đồ án | Tài sản của nhóm, dùng cho đồ án |

## Khung hình màn giới thiệu (`public/intro/`)

Mỗi cảnh là một chuỗi ảnh WebP cắt từ clip Pixabay bên dưới. Mỗi clip chỉ lấy một đoạn, rồi xuất thành hai bộ: `d/` khổ ngang 1280×720 và `m/` khổ dọc 540×960 (khung dọc được cắt riêng để chủ thể nằm giữa màn hình điện thoại). Tất cả các cảnh được chỉnh chung một bảng màu: nâng vùng tối, giảm độ bão hoà, vùng tối ngả tím nhạt, vùng sáng ngả hồng đào cho hợp nền hồ của ứng dụng. Vài cảnh được cân lại nhiệt độ màu trước khi áp bảng màu chung. `peak.jpg` và `peak-m.jpg` là khung đầu của cảnh núi, dùng làm ảnh chờ.

| Thư mục | Nội dung | Đoạn dùng | Nguồn | Giấy phép |
| :--- | :--- | :--- | :--- | :--- |
| `peak/` | Dãy núi trên biển mây lúc hoàng hôn | 0–12 s, 48 khung | Pixabay, video ID 347325 | Pixabay Content License |
| `above/` | Bay trên biển mây | 0–10 s, 40 khung | Pixabay, video ID 18390 | Pixabay Content License |
| `mist/` | Bay vào sương phủ thung lũng sông | 1,5–12,5 s, 48 khung | Pixabay, video ID 227011 | Pixabay Content License |
| `forest/` | Rừng có nắng xuyên qua sương | 0,5–10,5 s, 48 khung | Pixabay, video ID 382582 | Pixabay Content License |
| `river/` | Flycam cửa sông ven biển lúc hoàng hôn | 0–12 s, 48 khung | Pixabay, video ID 380180 | Pixabay Content License |
| `town/` | Thị trấn ven biển lúc chạng vạng | 0–3,2 s, 24 khung | Pixabay, video ID 12866 | Pixabay Content License |
| `leaf/` | Giọt nước đọng rồi rơi khỏi chóp lá | 10,94–12,94 s, 50 khung | Pixabay, video ID 186706 | Pixabay Content License |
| `splash/` | Giọt nước chạm mặt hồ lúc hoàng hôn | 0–4,8 s, 48 khung | Pixabay, video ID 28460 | Pixabay Content License |
