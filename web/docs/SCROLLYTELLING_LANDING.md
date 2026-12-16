# Ý tưởng trang giới thiệu dạng scrollytelling: "Hành trình của một tin nhắn"

> Trạng thái: **ý tưởng, chưa triển khai** (ghi ngày 10/12/2026)
> Phạm vi: `web/` (Next.js 14). Phong cách hình ảnh theo **Bản 6 "Liquid Water"**, xem [DESIGN_SYSTEM_LIQUID_WATER.md](DESIGN_SYSTEM_LIQUID_WATER.md). Cập nhật ngày 12/12/2026.
> Canvas mô phỏng giao diện: https://claude.ai/artifact/XYpznA55VCqmLP123mNypQ (hàng "Bản 5")

## 1. Mục tiêu

- Có một trang giới thiệu mà người xem chỉ cần lướt xuống là hiểu toàn bộ luồng xử lý của SmartGuard. Trang này dùng tốt khi thuyết trình nghiệm thu.
- Có một **chủ thể xuyên suốt** là một tin nhắn lừa đảo. Chủ thể này biến đổi qua từng cảnh chứ không bị thay hẳn, để người xem thấy các bước liên kết với nhau.
- Câu chuyện bám đúng kiến trúc trong PA03: bóc tách thực thể → đồ thị Neo4j → chấm điểm → SOS → cảnh báo cộng đồng.

## 2. Vị trí trong ứng dụng

| Route | Nội dung | Chuyển động |
| :--- | :--- | :--- |
| `/` | Trang giới thiệu scrollytelling (tài liệu này) | Gắn theo thanh cuộn |
| `/dashboard` | Dashboard số liệu thật (Bản 5 · Tổng quan) | Tĩnh, chỉ có vài hiệu ứng nhỏ khi tải trang |
| `/verify`, `/report`, `/admin` | Các trang chức năng (Bản 5) | Tĩnh |

- Không áp dụng hiệu ứng cuộn cho các trang làm việc, vì người dùng (nhất là người lớn tuổi) cần tra cứu nhanh.
- Trên trang `/`, nút **"Bỏ qua, vào kiểm tra ngay"** luôn hiện ở góc màn hình.

## 3. Bố cục

- **Sân khấu:** khối `position: sticky` ở giữa màn hình, chứa chủ thể đang biến đổi.
- **Phần chữ:** các đoạn chữ giải thích cuộn qua bên cạnh sân khấu, mỗi đoạn ứng với một cảnh.
- **Màn hình hẹp:** sân khấu nằm trên, chữ nằm dưới.

## 4. Kịch bản 7 cảnh

Dữ liệu mẫu dùng chung với mock của backend: STK `1029384756`, SĐT `0987654321`, điểm `18.5`.

| # | Cảnh | Chủ thể trên sân khấu | Chuyển động khi lướt | Ứng với |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Tin nhắn đến | Bong bóng chat "Cho thuê phòng trọ Q10 giá rẻ… chuyển cọc vào STK 1029384756…" trên nền vân vòng tròn | Bong bóng trôi nhẹ vào giữa; dòng nhắc "Lướt xuống để xem SmartGuard phân tích" | FR-2.1 |
| 2 | Bóc tách thực thể | STK và SĐT sáng lên, nhấc ra khỏi bong bóng thành 2 viên (STK cam, SĐT xanh). Cụm "nhiều người đang hỏi", "chuyển cọc ngay" được gạch chân vàng | Viên thực thể tách ra theo vị trí cuộn; nhãn URGENCY, DEPOSIT hiện dần | FR-2.3, FR-2.4 |
| 3 | Dò đồ thị | 2 viên trở thành 2 nút đồ thị | Cạnh được vẽ dần theo bước 1 → 2 → 3, mỗi đoạn cuộn một bước, cho tới khi chạm 2 nút báo cáo màu đỏ | FR-3.1, FR-3.2 |
| 4 | Chấm điểm | 4 đoạn màu (đồ thị, thanh toán, cộng đồng, ảnh) | Các đoạn trượt vào và nối thành nửa vòng cung; số đếm lùi 100 → 18.5 | FR-3.3, FR-3.4, FR-3.5 |
| 5 | Cảnh báo và SOS | Vòng cung chuyển đỏ | Vòng cung thu nhỏ thành màn hình cảnh báo cuộc gọi trên điện thoại; một đường nối chạy sang điện thoại người bảo hộ đang nhận SOS | FR-1.3, FR-1.4, FR-4.2 |
| 6 | Cộng đồng | Nút đỏ | Nút rơi xuống thành điểm mới nhất trên biểu đồ 14 ngày; đường biểu đồ tự vẽ, rồi thẻ số liệu và băng tin cảnh báo xuất hiện | FR-4.1, dashboard |
| 7 | Kết thúc | Bong bóng chat trống | Bong bóng trở thành ô nhập "Dán tin nhắn bạn nghi ngờ" và nút **Kiểm tra ngay** (chuyển sang `/verify`) | Lời kêu gọi hành động |

**Phương án rút gọn nếu thiếu thời gian:** làm trước cảnh 1–4, bổ sung cảnh 5–7 sau.

## 5. Phong cách hình ảnh

> **Cập nhật 12/12/2026:** phong cách đã chốt là **Bản 6 "Liquid Water"** (nền giọt nước, kính lỏng, nút tròn kính tối, chuyển động như nước). Áp dụng theo [DESIGN_SYSTEM_LIQUID_WATER.md](DESIGN_SYSTEM_LIQUID_WATER.md). Trong câu chuyện, chủ thể xuyên suốt có thể là chính **giọt nước** của ảnh nền: tin nhắn rơi xuống mặt nước rồi tạo gợn thành các cảnh. Các token Bản 5 bên dưới chỉ còn để tham khảo.

### Token Bản 5 (cũ, chỉ tham khảo)

- **Nền và thẻ:**
  - Nền trang `#0b0b0d`.
  - Bề mặt thẻ `#131316`, viền `rgba(255,255,255,0.07)`, bo góc 20px.
- **Chữ:**
  - Chính `#ededef`, phụ `#a1a1aa`, mờ `#8b8b94`.
  - Font Be Vietnam Pro, tiêu đề 40px nét thường.
- **Màu nhấn:**
  - Màu dữ liệu chính: cam `#e76624`.
  - Bốn thành phần điểm phạt: `#338ced`, `#e76624`, `#00a888`, `#d28e05`.
- **Mức rủi ro (chỉ dùng cho mức rủi ro):** `#0aac23` an toàn, `#fbb315` thận trọng, `#f18a59` nguy cơ cao, `#dc3c3d` nguy hiểm.
- **Vân vòng tròn:** `repeating-radial-gradient(circle at 50% 60%, rgba(255,255,255,0.045) 0 1px, transparent 1px 7px)`. Chỉ đặt sau vòng cung và sân khấu, không phủ cả trang.
- **Vòng cung:** nửa vòng tròn nét 30px bo đầu, rãnh `#24242a`.
- **Tránh:**
  - Vầng sáng loang ở góc trang, nút chuyển màu, chấm phát sáng.
  - Tiêu đề phụ viết hoa giãn chữ.
  - Ô trang trí không mang thông tin.

## 6. Kỹ thuật

- **Thư viện:**
  - GSAP + ScrollTrigger: `pin` để ghim sân khấu, `scrub` để gắn chuyển động theo vị trí cuộn. GSAP miễn phí toàn bộ, kể cả plugin.
  - Lenis (tuỳ chọn) để cuộn mượt.
- **Đồ hoạ:**
  - Đồ thị và vòng cung vẽ bằng **SVG**; đường vẽ dần dùng `stroke-dasharray` / `stroke-dashoffset`.
  - Không dùng Cytoscape trong câu chuyện vì khó điều khiển theo cuộn. Cytoscape chỉ dùng ở `/verify`.
- **Hiệu năng:**
  - Chỉ animate `transform` và `opacity`.
  - Tránh `filter: blur` hay đổ bóng lớn trong lúc cuộn.
- **Trợ năng:**
  - Khi trình duyệt bật `prefers-reduced-motion: reduce`, hiển thị 7 cảnh thành các khối tĩnh xếp dọc.
  - Mọi chữ trong cảnh là chữ thật, không vẽ vào SVG/canvas.
  - Nút "Bỏ qua" truy cập được bằng bàn phím.
- **Tổ chức mã (đề xuất):**
  - `web/src/app/page.tsx`: trang `/` (scrollytelling).
  - `web/src/app/dashboard/page.tsx`: dashboard hiện tại chuyển sang đây.
  - `web/src/components/story/`: `StoryStage.tsx`, `SceneMessage.tsx`, `SceneExtract.tsx`, `SceneGraph.tsx`, `SceneScore.tsx`, `SceneAlert.tsx`, `SceneCommunity.tsx`, `SceneCta.tsx`.
  - `web/src/components/story/storyData.ts`: dữ liệu mẫu dùng chung cho các cảnh.

## 7. Ước lượng và rủi ro

- **Khối lượng:** khoảng 2–3 ngày công cho 7 cảnh, khoảng 1,5 ngày cho phương án rút gọn 4 cảnh.
- **Rủi ro 1 · Lệch tiến độ.** Hạn sprint là 21/12. Nên làm sau khi các trang chức năng `/verify`, `/report`, `/admin` đã ghép API thật.
- **Rủi ro 2 · Chậm trên máy yếu.** Kiểm tra trên laptop dùng để thuyết trình và trên một điện thoại Android tầm trung.
- **Rủi ro 3 · Người dùng không hiểu cần cuộn.** Giữ dòng nhắc cuộn ở cảnh 1 và nút "Bỏ qua" xuyên suốt.

## 8. Việc tiếp theo

- [ ] Chốt phong cách (Bản 5) với nhóm.
- [ ] Dựng bản mô phỏng tương tác 4 cảnh đầu trên canvas để cảm nhận nhịp cuộn.
- [ ] Cài `gsap` vào `web/package.json`, tạo khung `StoryStage` với sân khấu ghim.
- [ ] Làm lần lượt cảnh 1 → 4, rồi 5 → 7.
- [ ] Thêm phương án `prefers-reduced-motion` và kiểm tra trên điện thoại.
