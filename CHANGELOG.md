# Nhật ký cập nhật SmartGuard

Mọi bản phát hành đều ghi lại các thay đổi chính theo góc nhìn người dùng.

## [v1.0.2] - 2026-12-28

### Tính năng & đồng bộ mới
- Đồng bộ đầy đủ tính năng giữa **Android** và **Web**: bản đồ cảnh báo khu vực, đồ thị liên kết thực thể, tố cáo/khiếu nại ngay trên app, tài khoản & lịch sử tra cứu dùng chung theo từng người dùng.
- Bổ sung tính năng **Nhóm gia đình** (một nhóm chung, tắt tiếng cảnh báo theo từng thành viên) và hỗ trợ **thông báo đẩy SOS** trên cả Android (FCM) lẫn trình duyệt (Web Push).
- Bổ sung **giao diện đêm hồ trăng**, quét **QR bằng camera** trên Web và **tiện ích trình duyệt** cảnh báo sớm trang lừa đảo.

### Cải tiến & sửa lỗi
- Đồng bộ toàn bộ cấu hình Firebase FCM, Google Safe Browsing và Đăng nhập Google về cùng project **`smartguard-518821`** để sửa dứt điểm lỗi lấy FCM token (`API_KEY_INVALID`) khi gửi SOS 2 máy.
- Chuẩn hóa ngôn ngữ cảnh báo dễ hiểu hơn cho người dùng cuối và khắc phục các lỗi nghiệm thu trên thiết bị thật.

### Hướng dẫn cài đặt
- Tải **`SmartGuard-v1.0.2.apk`** và cài đè trực tiếp lên bản `v1.0.0` / `v1.0.1` từ GitHub Releases mà không mất dữ liệu.
- Máy cài lần đầu: Android 8.0 trở lên, cấp quyền lọc cuộc gọi, đọc thông báo và hiển thị cảnh báo nổi.

## [v1.0.1] - 2026-12-26

### Tính năng & giao diện mới
- Áp dụng trọn bộ giao diện **Liquid Water** trên ứng dụng Android với nền hồ nước sáng, hiệu ứng kính lỏng, bộ chữ `Fraunces` và `Plus Jakarta Sans`.
- Đồng bộ biểu tượng **SmartGuard** mới trên cả biểu tượng launcher Android và giao diện Web.
- Bổ sung thanh tab điều hướng dưới đáy, trang mẹo phòng tránh lừa đảo, tìm kiếm lịch sử không dấu, nút dán nhanh từ bộ nhớ tạm và chi tiết hồ sơ khiếu nại trên Web.
- Bổ sung nút **Đăng nhập bằng Google**, trang **Chính sách bảo mật** (`/privacy`) và tương tác bản đồ nâng cao trên Web.

### Cải tiến & sửa lỗi
- Cải thiện hiển thị trạng thái rủi ro rõ ràng hơn: chỉ hiển thị `An toàn · Đã xác minh chính thức` khi thuộc danh sách chính thống; các đối tượng chưa có ghi nhận sẽ hiển thị `– · chưa có ghi nhận` để tránh chủ quan.
- Cải thiện căn chỉnh glider, nút ẩn/hiện mật khẩu dạng icon động `MorphIcon` và giữ đúng tỉ lệ ảnh xem trước biên lai.
- Khắc phục lỗi lệch ngày/giờ khi tải trang Tổng quan lần đầu.

### Hướng dẫn cài đặt
- Nếu máy đang cài bản APK `v1.0.0` từ GitHub Releases, chỉ cần tải tệp `SmartGuard-v1.0.1.apk` và cài đè trực tiếp không mất dữ liệu.
- Với máy cài lần đầu: tải APK đính kèm, mở trên Android 8.0+ và cấp đầy đủ quyền lọc cuộc gọi, đọc thông báo và hiển thị cảnh báo nổi.

## [v1.0.0-preview] - 2026-12-24

### Tính năng chính
- Tự động cảnh báo bằng khung đỏ khi có cuộc gọi từ số nghi ngờ lừa đảo, hiển thị rõ lý do nguy hiểm mà không tự ý ngắt cuộc gọi.
- Hỗ trợ gửi **SOS khẩn cấp** tới người thân đã xác nhận liên kết hai chiều, có nút bấm độc lập và thông báo chính xác trạng thái đã gửi hay chưa kết nối.
- Kiểm tra nhanh số điện thoại, số tài khoản ngân hàng (kể cả khi viết cách nhóm hoặc xuống dòng), đường dẫn đáng ngờ và quét mã **VietQR** trực tiếp bằng camera.
- Cải thiện khung quét mã QR, thanh kết quả luôn hiển thị rõ ràng và tự đóng bàn phím khi tra cứu.
- Nhận diện đa dạng hơn các kịch bản lừa đảo phổ biến tại Việt Nam (đa cấp biến tướng, tuyển dụng thu phí, app vay nóng, giả mạo công an, đầu tư ảo và lừa đảo tình cảm).

### Cải tiến & sửa lỗi
- Không còn báo gửi SOS thành công giả khi người thân chưa xác nhận hoặc chưa đăng ký thiết bị.
- Không tự điền vị trí mặc định nếu điện thoại chưa chia sẻ GPS khi phát SOS tự động.
- Nâng cao khả năng nhận diện tên miền nhái thương hiệu và cuộc gọi hù dọa (kể cả khi không dấu).
- Chỉ đọc định danh cần thiết từ thông báo để cảnh báo, không lưu trữ nội dung tin nhắn riêng tư.

### Hướng dẫn cài đặt
- Tải tệp APK đính kèm bên dưới và mở trên điện thoại Android 8.0 trở lên.
- Cấp quyền lọc cuộc gọi, quyền đọc thông báo và quyền hiển thị cảnh báo nổi để sử dụng đầy đủ tính năng bảo vệ.
