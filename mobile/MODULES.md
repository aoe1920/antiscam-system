# Lộ trình Mobile theo module — dành cho Trương Bảo Nguyên

Đường dẫn tệp bên dưới tính từ `app/src/main/java/vn/edu/hcmus/smartguard/`. Cách cài đặt máy và cấu trúc thư mục: xem `README.md`.

Tài liệu chia 2 đầu việc `MB-1` và `MB-2` trong `docs/SPRINT_GUIDE.md` thành 10 module nhỏ. Mỗi module làm xong trong 0,5–1 ngày, có tiêu chí hoàn thành đo được và nên là một Pull Request riêng vào `main` từ nhánh `feature/mobile-<tên-module>`.

- **Hạn chót:** `MB-1` trước `16/12`, `MB-2` trước `23/12`.
- **Phạm vi sửa:** chỉ trong `mobile/`. Cần đổi định dạng JSON của API thì báo Tiến để cập nhật `docs/API_CONTRACT.md`.
- **Không đưa lên Git:** `google-services.json`, keystore (`*.jks`, `*.keystore`) và mật khẩu ký.
- **Kiểm thử mỗi module:** chạy trên máy thật Android 8.0 trở lên. Máy ảo không có SIM nên không thử được cuộc gọi.

---

## Trạng thái mã nguồn

Phần mã của M0–M9 đã được viết, mỗi module một commit, và đã build thật với Android SDK 34:

- `./gradlew assembleDebug assembleRelease` thành công, ra `app-debug.apk` và `app-release-unsigned.apk`.
- `./gradlew testDebugUnitTest`: 15/15 ca kiểm thử đạt.
- `./gradlew lintDebug`: 0 lỗi; còn 23 cảnh báo (phiên bản thư viện mới hơn, chuỗi chưa đưa vào `strings.xml`), không chặn build.

Lần build này dùng `google-services.json` giả, chưa chạy trên máy thật. Việc của Nguyên với mỗi module: cài APK lên máy thật và thử theo mục "Xong khi". Các việc không làm bằng mã được: lấy `google-services.json` thật (M0), tạo keystore và quay clip (M9, xem `RELEASE.md`).

**CI:** `.github/workflows/mobile.yml` tự chạy test, lint và build `app-debug.apk` mỗi lần push vào `mobile/`; tải APK ở tab Actions, mục Artifacts. Đặt nội dung `google-services.json` thật vào secret `GOOGLE_SERVICES_JSON` của repo để APK từ CI dùng được FCM/SOS; chưa đặt thì CI dùng tệp giả.

---

## Tổng quan

| Module | Tên | Thuộc | Chờ | Hạn |
| :---: | :--- | :---: | :--- | :---: |
| M0 | Môi trường, Gradle Wrapper, build debug | MB-1 | `google-services.json` từ Tiến | `15/12` |
| M1 | Định danh người dùng (bỏ SĐT cứng) | MB-1 | M0 | `16/12` |
| M2 | Lớp mạng & chế độ ngoại tuyến | MB-1 | M0 | `16/12` |
| M3 | Lọc cuộc gọi `CallScreeningService` | MB-1 | M1, M2 | `17/12` |
| M4 | Lắng nghe thông báo | MB-1 | M2 | `17/12` |
| M5 | Cảnh báo đỏ đè màn hình | MB-1 | M0 | `18/12` |
| M6 | FCM, SOS và liên kết bảo hộ | MB-1 | M1, M2 | `19/12` |
| M7 | Quét VietQR | MB-1 | M2 | `19/12` |
| M8 | Màn hình chính & hướng dẫn cấp quyền | MB-2 | M3–M7 | `21/12` |
| M9 | Ký release, quay clip 2 máy | MB-2 | M8, dữ liệu thật từ `BE-1`/`QA-1` | `23/12` |

M0 bắt buộc làm trước. M1 và M2 làm song song; M3–M7 độc lập nhau nên có thể đổi thứ tự khi bị chặn. Đến `16/12` cần có `app-debug.apk` chạy được (M0 + M1 + M2) để đạt mốc `MB-1`; M3–M7 là phần hoàn thiện tiếp theo.

---

## M0. Môi trường, Gradle Wrapper & build debug

- **Chờ:** Tiến gửi `google-services.json` (package `vn.edu.hcmus.smartguard`).
- **Việc:**
  1. Cài Android Studio (JDK 17, SDK 34), mở thư mục `mobile/`.
  2. Chép `google-services.json` vào `mobile/app/` (đã bị `.gitignore` chặn, kiểm tra `git status` không thấy tệp này).
  3. Sync Gradle. Nếu lỗi plugin, kiểm tra phiên bản trong `mobile/build.gradle.kts` và `gradle/wrapper/gradle-wrapper.properties`.
  4. Sinh `gradlew`, `gradlew.bat`, `gradle/wrapper/gradle-wrapper.jar` rồi commit (`./gradlew wrapper` hoặc để Android Studio sinh).
  5. Chạy `./gradlew assembleDebug`, lấy `app/build/outputs/apk/debug/app-debug.apk`.
- **Xong khi:** APK cài được lên máy thật và mở được `MainActivity` mà không crash. PR chứa Gradle Wrapper.

## M1. Định danh người dùng (bỏ SĐT cứng)

- **Tệp:** `data/local/UserPrefs.kt`, `data/device/DeviceRegistrar.kt`, `domain/PhoneValidator.kt`, `ui/home/HomeScreen.kt`.
- **Vấn đề hiện tại:** SĐT `0912345678` đang ghi cứng ở `MainActivity.onCreate` (`syncFcmToken`) và ở lời gọi `triggerSos` trong `SmartGuardCallScreeningService`. Ô "SĐT của bạn" ở màn hình chính chỉ nằm trong state, tắt app là mất.
- **Việc:**
  1. Tạo `data/local/UserPrefs.kt` lưu `userPhone` bằng `SharedPreferences` hoặc DataStore.
  2. `MainActivity` đọc/ghi qua `UserPrefs`; khi đổi SĐT thì gọi lại `registerDevice`.
  3. `CallScreeningService` và các service khác lấy SĐT từ `UserPrefs`; nếu chưa có thì bỏ qua bước phát SOS, không dùng số giả.
  4. Kiểm tra định dạng SĐT Việt Nam (10 chữ số, bắt đầu bằng 0) trước khi lưu.
- **Xong khi:** nhập SĐT một lần, tắt mở lại app vẫn còn; không còn chuỗi `0912345678` trong mã (`grep -r 0912345678 mobile/`).

## M2. Lớp mạng & chế độ ngoại tuyến

- **Tệp:** `data/remote/SmartGuardApi.kt`, `data/remote/Models.kt`, `data/local/LocalOfflineBlacklist.kt`, `AndroidManifest.xml`.
- **Vấn đề hiện tại:**
  - `SmartGuardNetwork` dùng `connectTimeout` 1,5 giây và `readTimeout` 2 giây cho mọi lời gọi. Render gói miễn phí có thể mất hàng chục giây để thức dậy, nên tra cứu trên màn hình chính dễ báo lỗi oan.
  - `android:usesCleartextTraffic="true"` trong manifest trong khi API đã dùng HTTPS.
  - `LocalOfflineBlacklist.KNOWN_CRITICAL_NUMBERS` đang rỗng.
- **Việc:**
  1. Tách hai `OkHttpClient`: client nhanh (1,5 s/2 s) chỉ cho `CallScreeningService`; client thường (connect 10 s, read 30 s) cho giao diện, SOS và quét QR.
  2. Đặt `usesCleartextTraffic="false"`.
  3. Thêm `HttpLoggingInterceptor` chỉ cho bản debug, không in nội dung nhạy cảm ở release.
  4. Cho `LocalOfflineBlacklist` đọc danh sách từ tệp `assets/offline_blacklist.json` (cập nhật từ dữ liệu thật mà QA nạp; ban đầu để rỗng).
- **Xong khi:** gọi `/verify/entity` từ giao diện khi Render đang ngủ vẫn thành công; tắt Wi-Fi/4G thì trả `UNVERIFIED_OFFLINE`, không crash.

## M3. Lọc cuộc gọi (`SmartGuardCallScreeningService`)

- **Tệp:** `service/call/SmartGuardCallScreeningService.kt`.
- **Chờ:** M1, M2.
- **Việc:**
  1. Kiểm tra màn hình chính xin được vai trò `ROLE_CALL_SCREENING` (`MainActivity.requestCallScreeningRole`); xử lý kết quả trả về thay cho `startActivityForResult` đã lỗi thời (dùng `ActivityResultContracts.StartActivityForResult`).
  2. Cuộc gọi từ số trong danh bạ thì bỏ qua. Cần xin quyền `READ_CONTACTS` lúc chạy (manifest đã khai báo nhưng chưa có đoạn xin quyền nào); chưa cấp quyền thì coi mọi số là số lạ.
  3. `respondToCall` phải được gọi kể cả khi lỗi mạng hay vượt thời gian, hiện chỉ gọi sau `scope.launch`; thêm `try/finally` hoặc `withTimeout` để cuộc gọi không bị treo.
  4. Giữ nguyên nguyên tắc không tự ngắt cuộc gọi.
- **Xong khi:** máy B gọi vào máy A bằng số lạ đã có trong hệ thống ở mức `CRITICAL` thì máy A hiện cảnh báo đỏ trước khi người dùng nghe máy; số trong danh bạ không hiện; ngoại tuyến vẫn đổ chuông bình thường.

## M4. Lắng nghe thông báo (`SmartGuardNotificationListenerService`)

- **Tệp:** `service/notification/SmartGuardNotificationListenerService.kt`, `domain/EntityExtractor.kt`.
- **Việc:**
  1. `BANK_ACCOUNT_REGEX` (`\b\d{8,16}\b`) bắt mọi dãy 8–16 chữ số, kể cả mã đơn hàng, mã OTP dài, thời gian. Siết lại: chỉ gửi dãy số khi có từ khóa lân cận như "STK", "số tài khoản", "chuyển khoản", hoặc tên ngân hàng.
  2. Loại trùng: cùng một thực thể trong 5 phút chỉ tra cứu một lần (cache trong bộ nhớ).
  3. Đảm bảo đúng `NFR-3`: không ghi log, không lưu, không gửi nội dung tin nhắn; chỉ gửi thực thể đã trích xuất. Rà soát toàn bộ `Log.*` trong service.
  4. Thêm `EXTRA_BIG_TEXT` bên cạnh `EXTRA_TEXT` vì tin dài bị cắt.
  5. Bổ sung kiểm thử đơn vị cho `extractIdentifiersOnly` trong `app/src/test/` (xem phần Kiểm thử bên dưới).
- **Xong khi:** nhận tin Zalo/SMS chứa SĐT hoặc STK đã bị gắn nhãn thì hiện cảnh báo đỏ; tin có mã đơn hàng bình thường không bị tra cứu; kiểm thử đơn vị đạt.

## M5. Cảnh báo đỏ đè màn hình (`RedAlertOverlayManager`)

- **Tệp:** `alert/RedAlertOverlayManager.kt`, `alert/AlertOverlayState.kt`, `alert/AlertSound.kt`.
- **Việc:**
  1. Chuẩn bị phương án khi chưa cấp quyền `SYSTEM_ALERT_WINDOW`: hiện tại hàm thoát âm thầm sau khi đăng thông báo. Thông báo `IMPORTANCE_HIGH` là đủ, nhưng phải cho thấy hướng dẫn cấp quyền ở M8.
  2. Android 13 trở lên cần quyền `POST_NOTIFICATIONS` lúc chạy (manifest đã khai báo, chưa xin lúc chạy), nếu không thông báo không hiện.
  3. Đặt lại kích thước chữ và khoảng đệm theo `dp` thay vì pixel (hiện `setPadding(36, 28, ...)` dùng pixel nên lệch giữa các máy).
  4. Tự đóng cảnh báo sau 30 giây; giữ nút "Đóng cảnh báo".
  5. Hai cảnh báo liên tiếp không được chồng view (đã gọi `dismiss` trước, kiểm tra lại trên máy thật).
- **Xong khi:** cảnh báo đỏ hiện đè lên ứng dụng khác, kể cả màn hình khóa nếu có thể; có thông báo đẩy kể cả khi chưa cấp quyền đè màn hình.

## M6. FCM, SOS và liên kết bảo hộ

- **Tệp:** `service/fcm/SmartGuardFcmService.kt`, `data/device/LocationHelper.kt`, `ui/MainActivity.kt`.
- **Vấn đề hiện tại:**
  - `onNewToken` đang để trống, nên khi token đổi thì máy chủ giữ token cũ và SOS không tới.
  - `onMessageReceived` chỉ cập nhật `AlertOverlayState`, chưa gọi `RedAlertOverlayManager.show`, nên người bảo hộ không thấy gì khi app chạy nền.
  - `SosTriggerPayload` dùng mặc định vị trí cố định ở TP.HCM (`lat = 10.762622`, `lng = 106.682333`).
- **Việc:**
  1. `onNewToken` gọi `registerDevice` với SĐT từ `UserPrefs`; nếu chưa có SĐT thì lưu token chờ gửi.
  2. `onMessageReceived` gọi `RedAlertOverlayManager.show(...)` và phát âm thanh cảnh báo, tôn trọng chế độ im lặng (`TC-07`).
  3. Lấy vị trí thật bằng `LocationManager` hoặc `FusedLocationProvider` khi phát SOS (xin quyền `ACCESS_FINE_LOCATION`); không lấy được thì gửi vị trí cuối đã biết, không dùng tọa độ giả.
  4. Màn hình chính có thêm thao tác người bảo hộ xác nhận lời mời qua `POST /sos/confirm-guardian` (xem `docs/API_CONTRACT.md` mục 2.4 để lấy định dạng yêu cầu).
- **Xong khi:** máy A bấm "PHÁT SOS" thì máy B (đã liên kết) nhận thông báo đẩy và hiện cảnh báo đỏ, cả lúc app đang đóng.

## M7. Quét VietQR

- **Tệp:** `ui/qr/VietQrScannerDialog.kt`, `ui/home/HomeScreen.kt`.
- **Việc:**
  1. Kiểm tra luồng xin quyền `CAMERA` (đã có) khi từ chối vĩnh viễn: hiện nút mở cài đặt ứng dụng.
  2. Khi quét được, đóng camera ngay và chống gọi API nhiều lần cho cùng một khung hình.
  3. Thêm chọn ảnh từ thư viện: giải mã bằng ML Kit hoặc gửi `POST /verify/qr-image`.
  4. Kết quả hiển thị đầy đủ ngân hàng, STK, số tiền và mức rủi ro; nếu `trigger_sos` là `true` thì hiện cảnh báo đỏ (M5).
- **Xong khi:** quét 10 mã VietQR mẫu của `QA-1` đều giải mã đúng; mã không phải VietQR hiện thông báo lỗi rõ ràng, không crash.

## M8. Màn hình chính & hướng dẫn cấp quyền

- **Tệp:** `ui/home/HomeScreen.kt`, `ui/home/PermissionStatus.kt`, `ui/theme/Theme.kt`, `res/`.
- **Chờ:** M3–M7 để ghép.
- **Việc:**
  1. Thẻ "Quyền bảo vệ nền": hiện trạng thái đã cấp/chưa cấp cho từng quyền (lọc cuộc gọi, đọc thông báo, đè màn hình, thông báo, vị trí, danh bạ) thay vì chỉ có nút mở cài đặt.
  2. Thêm màn hình lịch sử gọi `GET /verify/history` (đã có hàm `getHistory` trong `SmartGuardApiService`, chưa dùng).
  3. Trạng thái tải (`CircularProgressIndicator`) và thông báo lỗi tiếng Việt khi mất mạng.
  4. Thêm biểu tượng ứng dụng (`mipmap`) và `themes.xml`, nhãn hiển thị `SmartGuard`.
  5. Chạy thử trên màn hình nhỏ (5 inch) và lớn; không bị che chữ.
- **Xong khi:** người dùng mới cài app làm theo màn hình chính là cấp đủ quyền mà không cần hướng dẫn thêm.

## M9. Ký release & quay clip 2 máy thật

- **Chờ:** M8; dữ liệu thật đã nạp từ `BE-1`/`QA-1`; hai điện thoại Android thật.
- **Việc:**
  1. Tạo keystore ký (`keytool`), giữ ngoài Git; cấu hình `signingConfigs` trong `app/build.gradle.kts` đọc mật khẩu từ biến môi trường hoặc `local.properties`.
  2. `./gradlew assembleRelease` ra `SmartGuard-release.apk`; cài thử trên máy sạch.
  3. Gửi APK cho Tiến (phát hành `v1.0.0` ở `BE-2`) và cho Quyền (`QA-2`).
  4. Quay video gốc: (a) máy B gọi/nhắn từ thực thể vi phạm thật đã nạp, máy A hiện `RedAlertOverlayManager`; (b) máy A bấm SOS, máy B nhận FCM; (c) quét một mã VietQR.
- **Xong khi:** có `SmartGuard-release.apk` và các video gốc gửi Quyền trước `23/12`.

---

## Kiểm thử đơn vị đề xuất

`mobile/` chưa có thư mục `app/src/test/`. Thêm dần khi làm từng module để CI/PR dễ duyệt:

- `extractIdentifiersOnly` (M4): SĐT `+84`, STK có/không từ khóa, URL, chuỗi không có thực thể.
- `LocalOfflineBlacklist.checkOffline` (M2): chuẩn hóa `+84` thành `0`, số trong/ngoài danh sách.
- Kiểm tra định dạng SĐT (M1).

Cần thêm `testImplementation("junit:junit:4.13.2")` vào `app/build.gradle.kts`.

---

## Quy trình mỗi module

1. `git checkout main && git pull`, tạo nhánh `feature/mobile-<module>` (ví dụ `feature/mobile-m1-user-prefs`).
2. Làm, chạy trên máy thật, chạy `./gradlew assembleDebug`.
3. Mở Pull Request, mô tả đã thử kịch bản nào và đính ảnh chụp màn hình hoặc clip ngắn.
4. Đợi CI xanh và Tiến duyệt rồi mới gộp.

---

## Điểm cần Nguyên hỏi Tiến sớm

- `google-services.json` (chặn M0).
- Một tài khoản/SĐT thử đã đăng ký trên Supabase để thử SOS và liên kết bảo hộ.
- Có thực thể `CRITICAL` thật đã nạp vào DB chưa; nếu chưa thì M3, M4, M9 chưa thử được bằng dữ liệu thật.
