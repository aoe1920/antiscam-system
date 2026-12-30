# Ứng dụng Di động Android — Kotlin

Ứng dụng di động chuyên biệt trên hệ điều hành Android thuộc Module D của hệ thống **SmartGuard**.

---

## 1. Thông số kỹ thuật

- **Ngôn ngữ & Giao diện:** Kotlin, Jetpack Compose Material 3
- **Minimum SDK:** Android 8.0 API Level 26
- **Target SDK:** Android 14 API Level 34
- **Thư viện chính:** Retrofit 2, OkHttp 4, Firebase Cloud Messaging, CameraX và Google ML Kit Barcode Scanning

---

## 2. Các dịch vụ hệ thống Android cốt lõi

### 2.1. `SmartGuardCallScreeningService`
- Đón đầu các cuộc gọi đến từ số ngoài danh bạ, gửi tra cứu nhanh lên nhánh Fast-Path của Backend hoặc tự động chuyển sang danh sách đen ngoại tuyến `LocalOfflineBlacklist` khi mất kết nối mạng.
- Hiển thị biểu ngữ cảnh báo đỏ `RedAlertOverlayManager` trước khi người dùng quyết định nghe máy, kèm chuông và rung lặp lại tối đa 30 giây. App không bao giờ tự ý ngắt cuộc gọi: thẻ chỉ có nút "Ngắt cuộc gọi" để người dùng tự bấm (Android 10 trở lên, cần quyền gọi điện và danh bạ).

### 2.2. `SmartGuardNotificationListenerService`
- Đọc thông báo đến từ ứng dụng nhắn tin và chỉ bóc tách cục bộ các định danh thanh toán gồm số điện thoại, số tài khoản ngân hàng có ngữ cảnh giao dịch và đường dẫn URL.
- Đảm bảo quyền riêng tư người dùng: không lưu trữ và không truyền nội dung hội thoại cá nhân về máy chủ.

### 2.3. `SmartGuardFcmService` và Bảo hộ Gia đình SOS
- Tự động đồng bộ `fcm_token` lên `POST /api/v1/sos/register-device`, nhận gói tin đẩy dữ liệu ưu tiên cao từ Firebase Cloud Messaging khi người thân phát tín hiệu khẩn cấp và bật cảnh báo đỏ kèm âm thanh theo chế độ âm lượng của thiết bị.

---

## 3. Cấu trúc thư mục

```text
mobile/
├── build.gradle.kts
├── settings.gradle.kts
├── gradle.properties
├── gradle/
│   ├── libs.versions.toml
│   └── wrapper/
├── gradlew, gradlew.bat
├── RELEASE.md
└── app/
    ├── build.gradle.kts
    ├── google-services.json        — Tệp cấu hình cục bộ, không đưa lên Git
    └── src/
        ├── main/
        │   ├── AndroidManifest.xml
        │   ├── assets/offline_blacklist.json
        │   ├── res/
        │   └── java/vn/edu/hcmus/smartguard/
        │       ├── SmartGuardApp.kt
        │       ├── alert/          — RedAlertOverlayManager, AlertCard, AlertSource, AlertTone, AlertSound, SosMessage
        │       ├── data/           — Retrofit API, DTO, UserPrefs, LocalOfflineBlacklist, DeviceRegistrar, LocationHelper
        │       ├── domain/         — PhoneValidator, EntityExtractor, EntityTypeGuesser, RiskPolicy, VietQrDetector
        │       ├── service/        — SmartGuardCallScreeningService, SmartGuardNotificationListenerService, SmartGuardFcmService
        │       └── ui/             — MainActivity, HomeScreen (4 tab), HomeController, VietQrScannerDialog, water/ và theme/ theo Liquid Water
        └── test/java/vn/edu/hcmus/smartguard/
```

---

## 4. Cài đặt và biên dịch

1. Cài đặt **Android Studio** đi kèm JDK 17 và **Android SDK Platform 34**.
2. Sao chép kho mã nguồn và mở đúng thư mục `mobile/` trong Android Studio:
   ```bash
   git clone https://github.com/aoe1920/antiscam-system.git
   ```
3. Đặt tệp `google-services.json` của gói `vn.edu.hcmus.smartguard` vào `mobile/app/google-services.json`.
4. Đồng bộ Gradle và chạy kiểm thử hoặc đóng gói từ dòng lệnh trong thư mục `mobile/`:

```bash
./gradlew testDebugUnitTest
./gradlew lintDebug
./gradlew assembleDebug
```

Mỗi khi có thay đổi trong `mobile/`, pipeline `.github/workflows/mobile.yml` trên GitHub Actions tự động chạy kiểm thử đơn vị, kiểm tra Lint và xuất tệp `app-debug.apk` sử dụng biến bí mật `GOOGLE_SERVICES_JSON`. Quy trình ký số bản phát hành xem tại [RELEASE.md](RELEASE.md).
