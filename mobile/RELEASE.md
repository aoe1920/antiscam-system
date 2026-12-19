# Quy trình Ký số Bản phát hành và Quay video Nghiệm thu

## 1. Khởi tạo Keystore ký số

Thực hiện một lần trên máy cục bộ và lưu trữ tệp `.jks` bên ngoài kho Git:

```bash
keytool -genkeypair -v -keystore ~/smartguard-release.jks -alias smartguard -keyalg RSA -keysize 2048 -validity 10000
```

## 2. Khai báo thông số ký số

Bổ sung vào tệp `mobile/local.properties` hoặc khai báo qua biến môi trường hệ thống:

```properties
SMARTGUARD_KEYSTORE=/duong/dan/tuyet/doi/smartguard-release.jks
SMARTGUARD_KEYSTORE_PASSWORD=...
SMARTGUARD_KEY_ALIAS=smartguard
SMARTGUARD_KEY_PASSWORD=...
```

## 3. Biên dịch tệp APK

```bash
cd mobile
./gradlew testDebugUnitTest
./gradlew assembleDebug
./gradlew assembleRelease
```

Đổi tên tệp đầu ra tại `app/build/outputs/apk/release/app-release.apk` thành `SmartGuard-release.apk` để phục vụ kiểm thử nghiệm thu `QA-2` và phát hành phiên bản `v1.0.0`.

## 4. Kịch bản quay video trên hai thiết bị thật

Chuẩn bị hai điện thoại Android 8.0 trở lên đã cài đặt ứng dụng, cấp đủ quyền bảo vệ nền, lưu số điện thoại từng máy và hoàn tất liên kết bảo hộ hai chiều giữa máy người dùng **A** và máy người bảo hộ **B**:

1. **Cảnh báo cuộc gọi:** Gọi tới máy **A** từ số điện thoại đã gắn nhãn `CRITICAL` trên hệ thống để ghi hình biểu ngữ `RedAlertOverlayManager` bật đè lên màn hình trước khi nhận cuộc gọi.
2. **Cảnh báo tin nhắn:** Gửi tin nhắn chứa số điện thoại hoặc số tài khoản vi phạm tới máy **A** để ghi hình cảnh báo tự động từ `SmartGuardNotificationListenerService`.
3. **Phát tín hiệu SOS:** Thao tác bấm nút **SOS** trên máy **A** và ghi hình máy **B** nhận thông báo đẩy FCM kèm cảnh báo khẩn cấp ngay cả khi ứng dụng đang chạy nền.
4. **Quét mã VietQR:** Dùng máy **A** quét mã thanh toán VietQR kiểm thử để hiển thị ngân hàng thụ hưởng, số tài khoản, số tiền và mức đánh giá rủi ro.
