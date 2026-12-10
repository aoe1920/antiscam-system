# Ứng dụng Di động Android (Kotlin)

Ứng dụng di động chuyên biệt trên hệ điều hành Android (Module D) của hệ thống **SmartGuard**.

---

## 1. Thông số kỹ thuật
- **Ngôn ngữ & Giao diện:** Kotlin, Jetpack Compose (Material 3)
- **Minimum SDK:** Android 8.0 (API Level 26) — yêu cầu tối thiểu cho `CallScreeningService` và `NotificationListenerService`
- **Target SDK:** Android 14 (API Level 34)
- **Thư viện chính:**
  - Retrofit 2 + OkHttp 3: Giao tiếp REST API với máy chủ Backend FastAPI
  - Firebase Cloud Messaging (`firebase-messaging-ktx`): Nhận thông báo đẩy khẩn cấp SOS và cảnh báo khu vực
  - Google ML Kit Barcode Scanning (`17.2.0`): Giải mã mã thanh toán VietQR từ camera hoặc ảnh chụp

---

## 2. Các dịch vụ hệ thống Android cốt lõi (`AndroidManifest.xml`)

### 2.1. `SmartGuardCallScreeningService` (Lọc cuộc gọi số lạ)
- **Mục đích:** Đón đầu các cuộc gọi đến ngoài danh bạ, gửi tra cứu nhanh lên Backend (tự động chuyển sang danh sách đen cục bộ `LocalOfflineBlacklist` khi mất mạng) và hiển thị biểu ngữ cảnh báo đỏ trước khi người dùng quyết định nghe máy (không tự ý ngắt cuộc gọi).
- **Khai báo Manifest:**
  ```xml
  <service
      android:name=".service.SmartGuardCallScreeningService"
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
      android:name=".service.SmartGuardNotificationListenerService"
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

## 3. Hướng dẫn mở và biên dịch bằng Android Studio

1. Khởi động **Android Studio** (JDK 17, Android SDK 34).
2. Chọn **Open** và trỏ đến thư mục `mobile/`.
3. Đặt tệp `google-services.json` (từ Firebase Console, package `vn.edu.hcmus.smartguard`) vào đường dẫn `mobile/app/google-services.json` *(tệp này được chặn trong `.gitignore`, không đẩy lên GitHub)*.
4. Chờ **Sync Project with Gradle Files** hoàn tất (kiểm tra `API_BASE_URL` trong `mobile/app/build.gradle.kts` đã trỏ tới `https://smartguard-hcmus-api.onrender.com/api/v1/`).
5. Cài đặt lên thiết bị Android 8.0+ thật và cấp 3 quyền bảo vệ nền ngay trên màn hình chính của ứng dụng.
