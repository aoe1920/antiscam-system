# Ứng dụng Di động Android (Kotlin)

Ứng dụng di động chuyên biệt trên hệ điều hành Android thuộc Module D của hệ thống **SmartGuard**.

---

## 1. Thông số kỹ thuật
- **Ngôn ngữ & Giao diện:** Kotlin, Jetpack Compose Material 3
- **Minimum SDK:** Android 8.0 API Level 26 — mức tối thiểu cho `CallScreeningService` và `NotificationListenerService`
- **Target SDK:** Android 14 API Level 34
- **Thư viện chính:**
  - Retrofit 2 + OkHttp 3: Giao tiếp REST API với máy chủ Backend FastAPI
  - Firebase Cloud Messaging: Nhận thông báo đẩy khẩn cấp SOS và cảnh báo khu vực
  - Google ML Kit Barcode Scanning: Giải mã mã thanh toán VietQR từ camera hoặc ảnh chụp

---

## 2. Các dịch vụ hệ thống Android cốt lõi (`AndroidManifest.xml`)

### 2.1. `SmartGuardCallScreeningService` (Lọc cuộc gọi số lạ)
- **Mục đích:** Đón đầu các cuộc gọi đến ngoài danh bạ, gửi tra cứu nhanh lên Backend (tự động chuyển sang danh sách đen cục bộ `LocalOfflineBlacklist` khi mất mạng) và hiển thị biểu ngữ cảnh báo đỏ trước khi người dùng quyết định nghe máy (không tự ý ngắt cuộc gọi).
- **Khai báo Manifest:**
  ```xml
  <service
      android:name=".service.call.SmartGuardCallScreeningService"
      android:exported="true"
      android:permission="android.permission.BIND_SCREENING_SERVICE">
      <intent-filter>
          <action android:name="android.telecom.CallScreeningService" />
      </intent-filter>
  </service>
  ```

### 2.2. `SmartGuardNotificationListenerService` (Lắng nghe thông báo thụ động)
- **Mục đích:** Đọc thông báo từ Zalo, Messenger, SMS, Email; chỉ trích xuất cục bộ các chuỗi khớp định dạng SĐT (10 chữ số), STK ngân hàng (8–16 chữ số) và URL.
- **Bảo vệ quyền riêng tư (`NFR-3`):** Tuyệt đối không lưu trữ hay gửi nội dung tin nhắn trò chuyện cá nhân về máy chủ.
- **Khai báo Manifest:**
  ```xml
  <service
      android:name=".service.notification.SmartGuardNotificationListenerService"
      android:exported="true"
      android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
      <intent-filter>
          <action android:name="android.service.notification.NotificationListenerService" />
      </intent-filter>
  </service>
  ```

### 2.3. `SmartGuardFcmService` & Cơ chế SOS Gia đình
- Tự động đồng bộ `fcm_token` lên `POST /api/v1/sos/register-device`, nhận thông báo đẩy SOS khẩn cấp từ người thân bảo hộ và phát âm thanh cảnh báo (tôn trọng trạng thái im lặng của hệ điều hành theo `TC-07`).

---

## 3. Cấu trúc thư mục

```text
mobile/
├── build.gradle.kts            # Khai báo plugin cấp project
├── settings.gradle.kts         # Kho Maven và module :app
├── gradle.properties           # Cờ AndroidX, bộ nhớ Gradle
├── gradle/
│   ├── libs.versions.toml      # Phiên bản mọi thư viện (sửa phiên bản ở đây)
│   └── wrapper/                # Gradle Wrapper 8.5
├── gradlew, gradlew.bat
├── MODULES.md                  # Lộ trình M0–M9
├── RELEASE.md                  # Ký APK và quay clip demo
└── app/
    ├── build.gradle.kts        # Cấu hình app, API_BASE_URL, ký release
    ├── google-services.json    # Tự chép vào, KHÔNG commit
    └── src/
        ├── main/
        │   ├── AndroidManifest.xml
        │   ├── assets/offline_blacklist.json
        │   ├── res/            # values/ (strings, colors, themes), drawable/, mipmap-anydpi-v26/
        │   └── java/vn/edu/hcmus/smartguard/
        │       ├── SmartGuardApp.kt          # Application: nạp danh sách đen ngoại tuyến
        │       ├── domain/                   # Logic thuần Kotlin, có kiểm thử đơn vị
        │       │   ├── PhoneValidator.kt
        │       │   ├── EntityExtractor.kt
        │       │   └── EntityTypeGuesser.kt
        │       ├── data/
        │       │   ├── remote/               # Retrofit: SmartGuardApi.kt, Models.kt (DTO)
        │       │   ├── local/                # UserPrefs.kt, LocalOfflineBlacklist.kt
        │       │   └── device/               # DeviceRegistrar.kt (FCM token), LocationHelper.kt
        │       ├── alert/                    # RedAlertOverlayManager.kt, AlertOverlayState.kt, AlertSound.kt
        │       ├── service/
        │       │   ├── call/                 # SmartGuardCallScreeningService.kt
        │       │   ├── notification/         # SmartGuardNotificationListenerService.kt
        │       │   └── fcm/                  # SmartGuardFcmService.kt
        │       └── ui/
        │           ├── MainActivity.kt       # Activity duy nhất, nhận intent từ thông báo
        │           ├── home/                 # HomeScreen.kt, PermissionStatus.kt
        │           ├── qr/                   # VietQrScannerDialog.kt
        │           └── theme/                # Theme.kt (màu, SmartGuardTheme)
        └── test/java/vn/edu/hcmus/smartguard/  # Kiểm thử JUnit, cùng cấu trúc package với main
```

Quy tắc đặt tệp mới:
- Gọi API mới: thêm DTO vào `data/remote/Models.kt` và hàm vào `SmartGuardApiService`.
- Logic không cần Android (regex, chuẩn hóa, tính điểm): đặt ở `domain/` và viết test trong `src/test/.../domain/`.
- Màn hình mới: tạo thư mục con trong `ui/` (ví dụ `ui/history/`), dùng màu từ `ui/theme/Theme.kt`.
- Dịch vụ nền mới: thư mục con trong `service/`, nhớ khai báo trong `AndroidManifest.xml`.
- Thêm thư viện: khai báo phiên bản trong `gradle/libs.versions.toml`, rồi `implementation(libs.xxx)` trong `app/build.gradle.kts`.

---

## 4. Cài đặt máy tính và chạy lần đầu

1. Cài **Android Studio** bản mới (đi kèm JDK 17) và trong SDK Manager cài **Android SDK Platform 34**.
2. Clone repo và mở **đúng thư mục `mobile/`** (không mở thư mục gốc repo):
   ```bash
   git clone https://github.com/ZzIsSs/antiscam-system-mobile
   ```
   Android Studio → **Open** → chọn `antiscam-system-mobile/mobile`.
3. Chép `google-services.json` (Firebase Console, package `vn.edu.hcmus.smartguard`) vào `mobile/app/google-services.json`. Thiếu tệp này thì build lỗi ở task `processDebugGoogleServices`.
4. Đợi **Sync Project with Gradle Files** xong. Android Studio tự tạo `local.properties` trỏ tới SDK.
5. Cắm điện thoại Android 8.0+ (bật **Tùy chọn nhà phát triển → Gỡ lỗi USB**), chọn thiết bị và bấm **Run**.
6. Trên app, cấp đủ quyền ở mục 1 của màn hình chính và lưu SĐT ở mục 3.

Lệnh dòng lệnh tương đương (chạy trong `mobile/`):

```bash
./gradlew testDebugUnitTest   # kiểm thử đơn vị
./gradlew lintDebug           # kiểm tra Lint, báo cáo ở app/build/reports/
./gradlew assembleDebug       # APK ở app/build/outputs/apk/debug/
./gradlew installDebug        # cài thẳng lên máy đang cắm
```

**CI:** mỗi lần push thay đổi trong `mobile/`, GitHub Actions (`.github/workflows/mobile.yml`) chạy test, lint và build; APK tải ở tab **Actions → Artifacts**. Đặt nội dung `google-services.json` thật vào secret `GOOGLE_SERVICES_JSON` (Settings → Secrets and variables → Actions) để APK từ CI dùng được FCM.

**Quy trình làm một module:** `git checkout main && git pull` → `git checkout -b feature/mobile-<module>` → code, chạy trên máy thật → `./gradlew testDebugUnitTest lintDebug` → push và mở Pull Request vào `main`.
