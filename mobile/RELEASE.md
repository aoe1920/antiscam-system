# Đóng gói bản phát hành và quay clip (M9)

## 1. Tạo keystore ký (làm một lần, giữ ngoài Git)

```bash
keytool -genkeypair -v -keystore ~/smartguard-release.jks -alias smartguard \
  -keyalg RSA -keysize 2048 -validity 10000
```

Giữ tệp `.jks` và mật khẩu ở nơi an toàn. Mất keystore thì không cập nhật được ứng dụng đã cài.

## 2. Khai báo thông tin ký

Thêm vào `mobile/local.properties` (đã bị `.gitignore` chặn) hoặc đặt thành biến môi trường:

```properties
SMARTGUARD_KEYSTORE=/đường/dẫn/tuyệt/đối/smartguard-release.jks
SMARTGUARD_KEYSTORE_PASSWORD=...
SMARTGUARD_KEY_ALIAS=smartguard
SMARTGUARD_KEY_PASSWORD=...
```

Không khai báo thì `assembleRelease` ra APK chưa ký, không cài được.

## 3. Build

```bash
cd mobile
./gradlew testDebugUnitTest      # chạy kiểm thử đơn vị
./gradlew assembleDebug          # app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease        # app/build/outputs/apk/release/app-release.apk
```

Đổi tên tệp release thành `SmartGuard-release.apk` rồi gửi Tiến (phát hành `v1.0.0`) và Quyền (`QA-2`).

## 4. Kịch bản quay clip 2 máy (A là máy nạn nhân, B là máy người bảo hộ)

Chuẩn bị: cài APK trên cả hai máy, cấp đủ quyền ở mục 1 của màn hình chính, lưu SĐT mỗi máy, A gửi lời mời bảo hộ và B xác nhận.

1. **Cảnh báo cuộc gọi:** máy khác gọi tới A bằng số đã gắn nhãn `CRITICAL` trong hệ thống. Quay cảnh A hiện cảnh báo đỏ đè màn hình trước khi bắt máy.
2. **Cảnh báo tin nhắn:** gửi tin Zalo hoặc SMS chứa SĐT, STK đó tới A. Quay cảnh cảnh báo đỏ hiện lên.
3. **SOS:** A bấm "SOS". Quay cảnh B nhận thông báo đẩy và cảnh báo đỏ.
4. **VietQR:** A quét một mã VietQR mẫu, quay kết quả ngân hàng, STK và điểm rủi ro.

Quay màn hình bằng trình quay có sẵn của máy, độ phân giải gốc, giữ nguyên video gốc.
