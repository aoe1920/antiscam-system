<div align="center">

**ĐẠI HỌC QUỐC GIA THÀNH PHỐ HỒ CHÍ MINH**  
**TRƯỜNG ĐẠI HỌC KHOA HỌC TỰ NHIÊN**  
KHOA CÔNG NGHỆ THÔNG TIN — BỘ MÔN CÔNG NGHỆ PHẦN MỀM  

---

**NHẬP MÔN CÔNG NGHỆ PHẦN MỀM**

# TÀI LIỆU KIỂM THỬ

### HỆ THỐNG KIỂM CHỨNG VÀ CẢNH BÁO LỪA ĐẢO TRỰC TUYẾN

| | |
|---:|:---|
| **Môn học** | Nhập môn Công nghệ Phần mềm |
| **Lớp học phần** | 24_31 |
| **Nhóm thực hiện** | Nhóm 03 |
| **Giảng viên hướng dẫn** | ThS. Ngô Ngọc Đăng Khoa |
| **Thành viên thực hiện** | 24120149 - Đặng Quang Tiến<br>24120334 - Hoàng Khang<br>24120397 - Trương Bảo Nguyên<br>24120425 - Sỉn Thăng Quyền |

*Thành phố Hồ Chí Minh, ngày 12 tháng 12 năm 2026*

</div>

---

## MỤC LỤC

- [1. Bảng đánh giá thành viên](#1-bang-danh-gia-thanh-vien)
- [2. Kế hoạch kiểm thử](#2-ke-hoach-kiem-thu-test-plan)
    - [2.1. Mục tiêu kiểm thử](#21-muc-tieu-kiem-thu)
    - [2.2. Phạm vi kiểm thử](#22-pham-vi-kiem-thu)
    - [2.3. Phương pháp kiểm thử](#23-phuong-phap-kiem-thu)
    - [2.4. Môi trường và dữ liệu kiểm thử](#24-moi-truong-va-du-lieu-kiem-thu)
    - [2.5. Tiêu chí đánh giá và nghiệm thu](#25-tieu-chi-danh-gia-va-nghiem-thu)
- [3. Test case](#3-test-case)
    - [3.1. Danh sách các test case](#31-danh-sach-cac-test-case)
    - [3.2. Đặc tả các test case](#32-dac-ta-cac-test-case)
        - [3.2.1. TC-01 — Đăng ký, đăng nhập và phân quyền theo vai trò](#tc-01)
        - [3.2.2. TC-05 — Giám sát cuộc gọi số lạ và kích hoạt cảnh báo đỏ + SOS](#tc-05)
        - [3.2.3. TC-10 — Chuyển phát tín hiệu SOS khẩn cấp tới người bảo hộ](#tc-10)
        - [3.2.4. TC-12 — Thẩm định đa phương thức bài đăng trên nhánh phân tích sâu](#tc-12)
        - [3.2.5. TC-13 — Giải mã VietQR chuẩn EMVCo Napas247 và tra cứu tài khoản](#tc-13)
        - [3.2.6. TC-17 — Kiểm tra giá trị biên thuật toán so khớp ảnh bằng pHash](#tc-17)
        - [3.2.7. TC-18 — Phân loại đòn tâm lý và sinh kịch bản giả định What-If](#tc-18)
        - [3.2.8. TC-22 — Truy vấn đường đi ngắn nhất trên đồ thị trong 3 bước](#tc-22)
        - [3.2.9. TC-25 — Kiểm tra giá trị biên thang điểm tín nhiệm và phân tầng rủi ro](#tc-25)
        - [3.2.10. TC-26 — Gửi báo cáo tố cáo kèm ảnh biên lai ủy nhiệm chi](#tc-26)

---

## DANH MỤC BẢNG BIỂU

- [Bảng 1 — Bảng đánh giá thành viên và tỷ lệ đóng góp](#bang-1)
- [Bảng 2 — Phạm vi kiểm thử theo bốn phân hệ chức năng](#bang-2)
- [Bảng 3 — Môi trường và công cụ phục vụ kiểm thử](#bang-3)
- [Bảng 4 — Tiêu chí đánh giá và nghiệm thu hệ thống](#bang-4)
- [Bảng 5 — Danh sách tổng hợp 34 ca kiểm thử hệ thống SmartGuard](#bang-5)
- [Bảng 6 — Đặc tả Test case TC-01](#bang-6)
- [Bảng 7 — Đặc tả Test case TC-05](#bang-7)
- [Bảng 8 — Đặc tả Test case TC-10](#bang-8)
- [Bảng 9 — Đặc tả Test case TC-12](#bang-9)
- [Bảng 10 — Đặc tả Test case TC-13](#bang-10)
- [Bảng 11 — Đặc tả Test case TC-17](#bang-11)
- [Bảng 12 — Đặc tả Test case TC-18](#bang-12)
- [Bảng 13 — Đặc tả Test case TC-22](#bang-13)
- [Bảng 14 — Đặc tả Test case TC-25](#bang-14)
- [Bảng 15 — Đặc tả Test case TC-26](#bang-15)

---

<a id="1-bang-danh-gia-thanh-vien"></a>

## 1. BẢNG ĐÁNH GIÁ THÀNH VIÊN

| MSSV | Họ và Tên | Đóng góp | Chữ ký |
|:---:|:---|:---:|:---:|
| 24120149 | Đặng Quang Tiến | 100% | |
| 24120334 | Hoàng Khang | 100% | |
| 24120397 | Trương Bảo Nguyên | 100% | |
| 24120425 | Sỉn Thăng Quyền | 100% | |

<p align="center" id="bang-1"><em>Bảng 1 — Bảng đánh giá thành viên và tỷ lệ đóng góp.</em></p>

---

<a id="2-ke-hoach-kiem-thu-test-plan"></a>

## 2. KẾ HOẠCH KIỂM THỬ

<a id="21-muc-tieu-kiem-thu"></a>

### 2.1. Mục tiêu kiểm thử

Hoạt động kiểm thử được thực hiện nhằm xác minh hệ thống SmartGuard đáp ứng đầy đủ các yêu cầu chức năng (`FR-0.1` đến `FR-5.6`), yêu cầu phi chức năng (`NFR-1` đến `NFR-8`) và kiến trúc đã đặc tả, bảo đảm sự phối hợp chính xác giữa ứng dụng Android, ứng dụng web, máy chủ xử lý nghiệp vụ và hệ thống cơ sở dữ liệu trước khi nghiệm thu.

Các mục tiêu kiểm thử trọng tâm gồm:

- Xác thực và bảo hộ gia đình: Xác minh cơ chế băm mật khẩu một chiều kèm muối ngẫu nhiên (`PBKDF2-HMAC-SHA256`), cấp phát mã thông báo JWT, phân quyền hai vai trò (`user`, `admin`) và thiết lập quan hệ bảo hộ gia đình hai chiều.
- Giám sát chủ động trên thiết bị di động: Đánh giá khả năng sàng lọc cuộc gọi từ số lạ ngoài danh bạ, trích xuất thực thể thanh toán từ thông báo và kích hoạt tín hiệu SOS khẩn cấp trên nền tảng Android.
- Thẩm định đa phương thức: Kiểm tra độ chính xác của toàn bộ chuỗi phân tích bao gồm tiếp nhận văn bản, đường dẫn, hình ảnh, clipboard và mã QR; trích xuất thực thể định danh tiếng Việt; giải mã chuẩn VietQR EMVCo Napas247; đánh giá an toàn đường dẫn; so khớp ảnh bằng mã băm tri giác pHash 64-bit; phân loại 4 đòn tâm lý, sinh kịch bản giả định What-If và lưu vết lịch sử tra cứu.
- Lõi đồ thị và chấm điểm tín nhiệm: Kiểm chứng thuật toán truy vấn đường đi ngắn nhất trong phạm vi tối đa 3 bước trên đồ thị Neo4j, công thức tính điểm tín nhiệm `ScoringService.calculate_score()`, quy tắc sàn nhãn rủi ro, quy tắc ghi đè mức `CRITICAL` và cấu trúc cây giải trình bằng chứng.
- Cộng đồng và quản trị hệ thống: Kiểm tra quy trình tố cáo kèm biên lai ủy nhiệm chi, kiểm duyệt báo cáo và đồng bộ sang đồ thị theo mẫu Outbox, phát sóng cảnh báo theo bán kính 3 km, xử lý khiếu nại chính chủ trong 48 giờ làm việc và các nghiệp vụ quản trị.
- Yêu cầu phi chức năng: Đánh giá thời gian phản hồi, quyền riêng tư dữ liệu cá nhân và cơ chế dự phòng khi các dịch vụ tích hợp bên ngoài gặp sự cố.

---

<a id="22-pham-vi-kiem-thu"></a>

### 2.2. Phạm vi kiểm thử

Phạm vi kiểm thử bao phủ toàn bộ bốn phân hệ chức năng của hệ thống SmartGuard như trình bày tại Bảng 2.

| Phân hệ | Nội dung kiểm thử trọng tâm |
| :--- | :--- |
| **Module A**<br>*Tài khoản, tố cáo và quản trị* | • Đăng ký, đăng nhập, phân quyền hai vai trò (`user`, `admin`) và liên kết người bảo hộ gia đình.<br>• Chuyển phát tín hiệu SOS qua FCM và phát sóng cảnh báo khu vực trong bán kính 3 km.<br>• Tiếp nhận báo cáo tố cáo kèm biên lai ngân hàng, kiểm duyệt và đồng bộ dữ liệu sang Neo4j.<br>• Tiếp nhận và giải quyết khiếu nại chính chủ trong thời hạn 48 giờ làm việc.<br>• Quản lý danh mục ngân hàng, hiệu chỉnh tham số rủi ro, khóa tài khoản vi phạm và lưu nhật ký kiểm toán. |
| **Module B**<br>*Lõi đồ thị và chấm điểm* | • Điều phối luồng kiểm chứng nhánh nhanh và nhánh phân tích sâu.<br>• Giải mã chuỗi VietQR chuẩn EMVCo Napas247 và xác thực ảnh mã QR.<br>• Chuẩn hóa, kiểm tra tên miền độc hại và tính khoảng cách Hamming pHash 64-bit.<br>• Phân loại 4 nhóm đòn tâm lý thao túng và sinh chuỗi kịch bản giả định What-If.<br>• Nạp dữ liệu, truy vấn liên kết $\le 3$ bước trên Neo4j, tính điểm tín nhiệm và phân tầng rủi ro. |
| **Module C**<br>*Ứng dụng web* | • Cổng kiểm chứng văn bản, đường dẫn, hình ảnh, clipboard và mã QR.<br>• Hiển thị cây giải trình điểm phạt, dải cảnh báo đòn tâm lý và lịch sử tra cứu.<br>• Trực quan hóa mạng lưới liên kết thực thể bằng Cytoscape.js và bản đồ cảnh báo khu vực.<br>• Biểu mẫu gửi tố cáo, khiếu nại và giao diện quản trị hệ thống. |
| **Module D**<br>*Ứng dụng Android* | • Giám sát cuộc gọi số lạ ngoài danh bạ thông qua `CallScreeningService`.<br>• Lắng nghe và bóc tách số tài khoản, số điện thoại, đường dẫn từ thông báo qua `NotificationListenerService`.<br>• Hiển thị cảnh báo đỏ toàn màn hình, phát âm thanh cảnh báo và kích hoạt SOS khi phát hiện rủi ro nghiêm trọng.<br>• Tiếp nhận thông báo đẩy SOS và cảnh báo khu vực qua FCM; tra cứu nhanh, quét QR bằng camera và xem lịch sử. |

<p align="center" id="bang-2"><em>Bảng 2 — Phạm vi kiểm thử theo bốn phân hệ chức năng.</em></p>

> Ngoài phạm vi kiểm thử: Hệ thống không thực hiện kiểm thử trên hệ điều hành iOS, không hỗ trợ giao dịch ngoại hối hay tiền mã hóa và không thực hiện thao tác phong tỏa tài khoản ngân hàng thực tế.

---

<a id="23-phuong-phap-kiem-thu"></a>

### 2.3. Phương pháp kiểm thử

Quá trình kiểm thử áp dụng phối hợp các kỹ thuật sau nhằm bảo đảm bao quát cả logic xử lý bên trong lẫn hành vi hệ thống ở góc độ người dùng:

- Kiểm thử đơn vị (Unit Testing): Xác minh độc lập các hàm nghiệp vụ cốt lõi phía máy chủ bằng `pytest`, gồm công thức tính điểm tín nhiệm `ScoringService.calculate_score()`, quy tắc sàn nhãn theo đòn tâm lý, quy tắc ghi đè mức `CRITICAL`, phép đo khoảng cách Hamming pHash, giải mã VietQR EMVCo và ràng buộc tổng trọng số.
- Kiểm thử tích hợp (Integration Testing): Kiểm tra giao tiếp REST API trên máy chủ FastAPI, tính toàn vẹn giao dịch dữ liệu, cơ chế đồng bộ Outbox sang Neo4j khi duyệt báo cáo hoặc xử lý khiếu nại, cùng khả năng xử lý ngoại lệ khi các dịch vụ ngoài (Google Safe Browsing, Gemini API, FCM) phát sinh lỗi hoặc quá thời gian chờ.
- Kiểm thử hệ thống (System Testing): Xác minh các luồng nghiệp vụ đầu cuối từ lúc nhận cuộc gọi lạ đến khi phát cảnh báo SOS tới người bảo hộ; từ lúc kiểm chứng bài đăng đa phương thức đến khi xuất cây giải trình; và từ lúc gửi tố cáo kèm biên lai đến khi kiểm duyệt và khiếu nại gỡ nhãn.
- Kiểm thử giá trị biên và ngoại lệ (Boundary & Negative Testing): Tập trung kiểm tra các ngưỡng quyết định (khoảng cách Hamming $d = 10$ và $d = 11$; biên 3 bước và 4 bước trên đồ thị; các mốc điểm tín nhiệm $80, 79, 50, 49, 25, 24$) cùng các đầu vào bất thường (thiếu biên lai tố cáo, ảnh QR hỏng, mất kết nối mạng).
- Kiểm thử phi chức năng: Đánh giá thời gian phản hồi, tính bảo mật quyền riêng tư trên thiết bị di động và độ tin cậy của các cơ chế dự phòng ngoại tuyến.

---

<a id="24-moi-truong-va-du-lieu-kiem-thu"></a>

### 2.4. Môi trường và dữ liệu kiểm thử

Môi trường và bộ công cụ phục vụ quá trình kiểm thử được tổng hợp tại Bảng 3.

| Thành phần | Môi trường / Công cụ sử dụng |
| :--- | :--- |
| Ứng dụng di động (Module D) | Thiết bị hoặc máy ảo chạy Android 8.0 trở lên (API 26–34), bộ nhớ RAM tối thiểu 2 GB. |
| Ứng dụng web (Module C) | Trình duyệt Chrome, Edge, Firefox; ứng dụng Next.js 14.1.4. |
| Máy chủ nghiệp vụ (Module A, B) | Python 3.14.7, FastAPI đóng gói Docker (`backend/Dockerfile`), triển khai trên nền tảng đám mây Render. |
| Cơ sở dữ liệu quan hệ & lưu trữ | PostgreSQL 16 và dịch vụ lưu trữ đối tượng trên Supabase. |
| Cơ sở dữ liệu đồ thị | Neo4j 5 (Neo4j Aura hoặc container cục bộ). |
| Dịch vụ tích hợp bên ngoài | Firebase Cloud Messaging (FCM), Google Safe Browsing API, Gemini Flash API. |
| Công cụ kiểm thử | Android Studio, Visual Studio Code, `pytest`, FastAPI `TestClient`. |

<p align="center" id="bang-3"><em>Bảng 3 — Môi trường và công cụ phục vụ kiểm thử.</em></p>

Dữ liệu kiểm thử được phân thành ba nhóm:

- Nhóm dữ liệu chức năng và biên: Bao gồm tài khoản người dùng thường (`role="user"`), tài khoản quản trị viên (`role="admin"`), cặp tài khoản liên kết bảo hộ; danh sách số điện thoại, số tài khoản ngân hàng, tài khoản mạng xã hội và tên miền hợp lệ lẫn vi phạm; các cặp ảnh gốc và ảnh biến đổi bit cho phép kiểm tra biên pHash ($d = 10$ và $d = 11$); hồ sơ tố cáo kèm ảnh biên lai ủy nhiệm chi và hồ sơ khiếu nại kèm mã băm SHA-256 số CCCD.
- Nhóm dữ liệu đồ thị: Bộ dữ liệu mô phỏng trên Neo4j gồm 1.150 nút dùng để kiểm chứng truy vấn đa bước và đo hiệu năng: `PhoneNumber` (300 nút), `BankAccount` (300 nút), `SocialProfile` (150 nút), `Domain` (50 nút), `ImageHash` (100 nút), `ScamReport` (200 nút) và `User` (50 nút).
- Nhóm dữ liệu đánh giá độ chính xác: Tập kiểm thử độc lập gồm tối thiểu 200 bài đăng và 100 ảnh mã QR được gán nhãn thủ công nhằm đánh giá độ chính xác trích xuất thực thể, giải mã QR, cùng tập 300 bài đăng tiếng Việt phục vụ đánh giá bộ phân loại đòn tâm lý.

---

<a id="25-tieu-chi-danh-gia-va-nghiem-thu"></a>

### 2.5. Tiêu chí đánh giá và nghiệm thu

Hệ thống được xác nhận đạt yêu cầu kiểm thử khi thỏa mãn đồng thời các tiêu chí nêu tại Bảng 4.

| Hạng mục đánh giá | Tiêu chí nghiệm thu |
| :--- | :--- |
| **Mức độ hoàn thành ca kiểm thử** | Toàn bộ 34 ca kiểm thử tại Bảng 5 được quản lý trạng thái rõ ràng; các ca kiểm thử trọng tâm đạt yêu cầu và không tồn tại lỗi nghiêm trọng làm gián đoạn luồng nghiệp vụ chính. |
| **Hiệu năng phản hồi (`NFR-1`)** | Nhánh sàng lọc cuộc gọi lạ hoàn tất dưới 500 ms; thời gian từ lúc phát hiện rủi ro đến khi hiển thị cảnh báo và gửi yêu cầu SOS tới FCM dưới 1 giây; truy vấn đồ thị tối đa 3 bước trên tập tối thiểu 1.000 nút dưới 500 ms. |
| **Độ chính xác nhận diện (`NFR-2`)** | Tỷ lệ trích xuất thực thể định danh tiếng Việt và giải mã mã QR/VietQR đạt $\ge 90\%$; phép so khớp ảnh pHash 64-bit áp dụng chính xác ngưỡng khoảng cách Hamming $d \le 10$. |
| **Quyền riêng tư (`NFR-3`)** | Ứng dụng Android không lưu trữ hoặc truyền tải nội dung hội thoại, âm thanh cuộc gọi cá nhân về máy chủ; toàn bộ giao tiếp thực hiện qua HTTPS/JSON. |
| **Độ tin cậy và dự phòng (`NFR-6`)** | Hệ thống duy trì hoạt động ổn định thông qua phương án dự phòng khi mất kết nối mạng hoặc khi dịch vụ bên ngoài gặp sự cố. |
| **Quy tắc nghiệp vụ (`FR-2`, `FR-3`, `FR-5`)** | Kịch bản What-If sinh tối thiểu 3 bước; cảnh báo khu vực phát đúng phạm vi bán kính 3 km; báo cáo tố cáo bắt buộc đính kèm ảnh biên lai chuyển khoản; khiếu nại chính chủ được giải quyết trong tối đa 48 giờ làm việc. |

<p align="center" id="bang-4"><em>Bảng 4 — Tiêu chí đánh giá và nghiệm thu hệ thống.</em></p>

---

<a id="3-test-case"></a>

## 3. TEST CASE

<a id="31-danh-sach-cac-test-case"></a>

### 3.1. Danh sách các test case

Bảng 5 tổng hợp 34 ca kiểm thử bao quát toàn bộ yêu cầu chức năng (`FR-0.1` đến `FR-5.6`), ca sử dụng (`U001` đến `U016`) và yêu cầu phi chức năng (`NFR-1` đến `NFR-8`) của hệ thống SmartGuard.

| STT | Tên test case | Đối tượng test | Ý nghĩa & Trạng thái thực thi |
| :---: | :--- | :--- | :--- |
| TC-01 | Đăng ký, đăng nhập và phân quyền theo vai trò | Module A — Xác thực & phân quyền<br>(`FR-0.1`, `U016`) | Kiểm tra đăng ký tài khoản mặc định vai trò `user`, băm mật khẩu một chiều, cấp token JWT và chặn vai trò `user` truy cập API của `admin` (`HTTP 403`).<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.1). |
| TC-02 | Từ chối truy cập đối với tài khoản bị khóa tạm hoặc khóa vĩnh viễn | Module A — Quản lý tài khoản<br>(`FR-0.1`, `FR-5.6`) | Kiểm tra ngoại lệ khi tài khoản ở trạng thái `suspended` hoặc `banned` thực hiện đăng nhập và gọi API.<br>Trạng thái: `Passed` (`test_tc02_tc33_suspend_and_ban_user_blocks_login_with_audit_log`). |
| TC-03 | Thiết lập liên kết người bảo hộ gia đình hai chiều | Module A — Liên kết bảo hộ<br>(`FR-0.2`, `U016`) | Kiểm tra người được bảo hộ gửi yêu cầu liên kết qua số điện thoại và người bảo hộ xác nhận chấp nhận thành công.<br>Trạng thái: `Passed` (`test_tc03_tc04_tc11_guardian_bidirectional_constraints_and_offline_fcm`). |
| TC-04 | Kiểm tra ngoại lệ khi tự liên kết bảo hộ hoặc liên kết trùng lặp | Module A — Ràng buộc bảo hộ<br>(`FR-0.2`) | Đảm bảo hệ thống từ chối yêu cầu tự liên kết với chính mình hoặc tạo trùng cặp bảo hộ đã tồn tại.<br>Trạng thái: `Passed` (`test_tc03_tc04_tc11_guardian_bidirectional_constraints_and_offline_fcm`). |
| TC-05 | Giám sát cuộc gọi số lạ ngoài danh bạ và bật cảnh báo đỏ + SOS | Module D & B — `CallScreeningService`<br>(`FR-1.1`, `FR-1.3`, `U001`, `U003`) | Kiểm tra số lạ có điểm tín nhiệm $< 25$ (hoặc nối tới báo cáo vi phạm $\le 3$ bước), xác minh kích hoạt cảnh báo đỏ và cờ SOS.<br>Trạng thái: `Passed (Backend)` / `Chờ kiểm thử thiết bị (Android)` (Đặc tả tại Mục 3.2.2). |
| TC-06 | Bỏ qua kiểm tra đối với cuộc gọi từ số đã lưu trong danh bạ | Module D — `CallScreeningService`<br>(`FR-1.1`, `U001`) | Đảm bảo ứng dụng không gửi truy vấn tra cứu lên máy chủ và không gây trễ cuộc gọi đối với số đã lưu trong danh bạ.<br>Trạng thái: `Chờ kiểm thử thiết bị (Android)`. |
| TC-07 | Xử lý cuộc gọi lạ khi mất kết nối mạng hoặc bật chế độ im lặng | Module D — Ứng dụng Android<br>(`FR-1.1`, `FR-1.3`, `U001`, `U003`) | Kiểm tra tra cứu danh sách đen cục bộ khi ngoại tuyến và phát âm thanh cảnh báo vượt chế độ im lặng đối với rủi ro nghiêm trọng.<br>Trạng thái: `Chờ kiểm thử thiết bị (Android)`. |
| TC-08 | Bóc tách số tài khoản, số điện thoại từ thông báo và bảo vệ quyền riêng tư | Module D — `NotificationListenerService`<br>(`FR-1.2`, `NFR-3`, `U002`) | Kiểm tra trích xuất chuỗi số tài khoản (`8–16 chữ số`) hoặc SĐT (`10 chữ số`) từ thông báo mà không truyền nội dung hội thoại về máy chủ.<br>Trạng thái: `Chờ kiểm thử thiết bị (Android)`. |
| TC-09 | Bỏ qua thông báo thông thường không chứa thực thể định danh thanh toán | Module D — `NotificationListenerService`<br>(`FR-1.2`, `U002`) | Đảm bảo tin nhắn thông thường không chứa số tài khoản, số điện thoại hoặc đường dẫn không bị phát cảnh báo nhầm.<br>Trạng thái: `Chờ kiểm thử thiết bị (Android)`. |
| TC-10 | Chuyển phát tín hiệu SOS khẩn cấp tới người bảo hộ qua FCM | Module A — `SOSService`<br>(`FR-1.4`, `FR-4.2`, `U003`) | Kiểm tra kích hoạt `POST /api/v1/sos/trigger` khi cờ `trigger_sos = true` hoặc người dùng thao tác thủ công, lưu sự kiện và chuyển phát qua FCM.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.3). |
| TC-11 | Xử lý chuyển phát thông báo SOS khi thiết bị người bảo hộ ngoại tuyến | Module A & D — Dịch vụ đẩy FCM<br>(`U003`) | Kiểm tra lưu giữ thông điệp SOS ở trạng thái chờ phân phối lại khi thiết bị người bảo hộ ngoại tuyến.<br>Trạng thái: `Passed (Backend)` (`test_tc03_tc04_tc11_guardian_bidirectional_constraints_and_offline_fcm`). |
| TC-12 | Tiếp nhận đa phương thức và trích xuất thực thể định danh tiếng Việt | Module B & C — Cổng tiếp nhận & NER<br>(`FR-2.1`, `FR-2.3`, `NFR-2`, `U004`) | Kiểm tra tiếp nhận văn bản, chuỗi VietQR và mã băm hình ảnh; bóc tách chính xác các thực thể định danh và hợp nhất điểm phạt.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.4). |
| TC-13 | Giải mã mã thanh toán VietQR chuẩn EMVCo Napas247 và tra cứu tài khoản | Module B — `VisionService`<br>(`FR-2.3`, `FR-2.6`, `U007`) | Kiểm tra giải mã URL VietQR và chuỗi TLV chuẩn EMVCo Napas247 trích xuất mã BIN ngân hàng, số tài khoản thụ hưởng và số tiền.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.5). |
| TC-14 | Từ chối ảnh tải lên không chứa mã QR hoặc mã QR bị hỏng | Module B — `VisionService`<br>(`FR-2.6`, `U004`) | Kiểm tra ngoại lệ khi ảnh không thể giải mã QR: hệ thống trả mã lỗi `400 QR_NOT_DETECTED` và không phát sinh lỗi máy chủ.<br>Trạng thái: `Passed` (`test_tc14_qr_image_rejects_non_qr_and_corrupted_upload`). |
| TC-15 | Kiểm tra độ an toàn của đường dẫn và nhận diện tên miền giả mạo | Module B — Bộ kiểm tra URL<br>(`FR-2.7`, `U007`) | Kiểm tra chuẩn hóa URL, đối chiếu danh sách tên miền độc hại kết hợp Google Safe Browsing nhằm phát hiện trang giả mạo ngân hàng.<br>Trạng thái: `Passed` (`test_tc15_tc16_url_inspection_and_safe_browsing_fallback`). |
| TC-16 | Dự phòng kiểm tra đường dẫn khi Google Safe Browsing gặp sự cố | Module B — Kiểm tra URL dự phòng<br>(`FR-2.7`, `NFR-6`) | Đảm bảo khi Google Safe Browsing lỗi hoặc quá thời gian chờ, hệ thống vẫn đối chiếu danh sách đen cục bộ và gắn cờ kết quả một phần.<br>Trạng thái: `Passed` (`test_tc15_tc16_url_inspection_and_safe_browsing_fallback`). |
| TC-17 | Kiểm tra giá trị biên thuật toán so khớp ảnh bằng mã băm pHash | Module B — `VisionService`<br>(`FR-2.2`, `NFR-2`, `U005`) | Kiểm tra ngưỡng khoảng cách Hamming của pHash 64-bit tại các giá trị $d = 0, 1, 10, 11, 64$ và xác nhận từ chối tệp ảnh hỏng.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.6). |
| TC-18 | Phân loại 4 đòn tâm lý và sinh kịch bản giả định What-If | Module B — `NLPService` & What-If<br>(`FR-2.4`, `FR-2.5`, `U004`, `U006`) | Kiểm tra nhận diện đúng 4 nhãn đòn tâm lý (`URGENCY`, `DEPOSIT`, `COMMISSION`, `AUTHORITY`), cộng điểm tổ hợp và sinh tối thiểu 3 bước What-If.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.7). |
| TC-19 | Chuyển sang phương án dự phòng cục bộ khi bộ phân loại chính hoặc Gemini gặp lỗi | Module B — Xử lý dự phòng AI<br>(`NFR-6`, `U004`) | Xác minh cơ chế chuyển tiếp tự động sang bộ phân loại dự phòng và mẫu kịch bản What-If cục bộ khi mô hình chính gặp lỗi.<br>Trạng thái: `Passed` (`test_tc19_transformer_and_gemini_fallbacks`). |
| TC-20 | Áp dụng quy tắc sàn nhãn rủi ro theo số lượng đòn tâm lý phát hiện được | Module B — `ScoringService`<br>(`FR-2.4`, `FR-3.5`) | Xác minh khi không có liên kết đồ thị vi phạm: 1 đòn tâm lý có nhãn tối thiểu `CAUTION`; từ 2 đòn trở lên tối thiểu `HIGH_RISK`.<br>Trạng thái: `Passed` (`test_tactic_floor_one_and_multi`). |
| TC-21 | Lưu vết và tra cứu lịch sử các lần kiểm chứng của người dùng | Module A, C & D — Lịch sử kiểm chứng<br>(`FR-2.8`, `U004`, `U007`) | Kiểm tra hệ thống lưu trữ đầy đủ điểm số, phân rã điểm phạt và thực thể đã kiểm chứng để người dùng truy vấn lại.<br>Trạng thái: `Passed` (`test_tc21_lookup_history_saved_and_queried`). |
| TC-22 | Truy vấn đường đi ngắn nhất trên đồ thị trong 3 bước và xuất cây giải trình | Module B — `GraphService`<br>(`FR-3.2`, `FR-3.4`, `NFR-1`, `U008`, `U009`) | Kiểm tra truy vấn liên kết tới báo cáo vi phạm trong phạm vi tối đa 3 bước và xuất cấu trúc nút/cạnh cho giao diện đồ thị.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.8). |
| TC-23 | Truy vấn thực thể chưa từng bị báo cáo và không có liên kết vi phạm | Module B — `GraphService`<br>(`FR-3.2`, `U008`) | Đảm bảo thực thể sạch không có liên kết vi phạm trả về điểm phạt đồ thị $S_g = 0$ và nhãn `SAFE` khi không có điểm phạt khác.<br>Trạng thái: `Passed` (`test_graph_safe_clean_phone`, `test_fast_path_clean_safe_phone`). |
| TC-24 | Kiểm tra quy tắc ghi đè mức CRITICAL tại biên 3 bước và bỏ qua ở bước thứ 4 | Module B — `ScoringService` & `GraphService`<br>(`FR-3.2`, `FR-3.3`) | Thực thể nối tới báo cáo vi phạm trong phạm vi $\le 3$ bước bị ghi đè nhãn `CRITICAL` và bật cờ SOS; thực thể cách 4 bước không bị phạt đồ thị.<br>Trạng thái: `Passed` (`test_graph_override_within_3_hops_and_ignore_4_hops`). |
| TC-25 | Kiểm tra các giá trị biên của thang điểm tín nhiệm và phân tầng nhãn rủi ro | Module B — `ScoringService`<br>(`FR-3.3`, `FR-3.5`) | Kiểm tra hàm `ScoringService.calculate_score()` và ánh xạ chính xác 4 mức rủi ro tại các mốc biên `80, 79, 50, 49, 25, 24`.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.9). |
| TC-26 | Gửi báo cáo tố cáo kèm ảnh biên lai ủy nhiệm chi ngân hàng | Module A & C — Cổng tố cáo<br>(`FR-5.1`, `U010`) | Kiểm tra biểu mẫu tiếp nhận tố cáo, lưu ảnh chứng từ ủy nhiệm chi, tính pHash và tạo bản ghi ở trạng thái chờ thẩm định.<br>Trạng thái: `Passed` (Đặc tả tại Mục 3.2.10). |
| TC-27 | Từ chối tiếp nhận báo cáo tố cáo thiếu ảnh biên lai chuyển tiền | Module A — Kiểm tra đầu vào tố cáo<br>(`FR-5.1`, `U010`) | Xác minh hệ thống từ chối tiếp nhận khi báo cáo không đính kèm ảnh biên lai ủy nhiệm chi hợp lệ.<br>Trạng thái: `Passed` (`test_tc27_tc28_tc29_tc30_report_moderation_outbox_retry_and_48h_dispute`). |
| TC-28 | Kiểm duyệt báo cáo, nạp đồ thị Neo4j và phát sóng cảnh báo khu vực 3 km | Module A & B — Kiểm duyệt & phát sóng<br>(`FR-3.1`, `FR-4.1`, `FR-5.2`, `U011`, `U013`) | Xác minh khi quản trị viên duyệt báo cáo, hệ thống nạp nút/cạnh vào đồ thị không trùng lặp và phát cảnh báo bán kính 3 km.<br>Trạng thái: `Passed` (`test_tc27_tc28_tc29_tc30_report_moderation_outbox_retry_and_48h_dispute`). |
| TC-29 | Đồng bộ lại dữ liệu sang Neo4j khi tác vụ đồng bộ gặp lỗi giữa chừng | Module A & B — Đồng bộ hai kho dữ liệu<br>(`FR-3.1`, `FR-5.2`) | Đảm bảo bản ghi lỗi đồng bộ (`FAILED`) được tác vụ nền chạy lại giữ tính nhất quán giữa PostgreSQL và Neo4j.<br>Trạng thái: `Passed` (`test_tc27_tc28_tc29_tc30_report_moderation_outbox_retry_and_48h_dispute`). |
| TC-30 | Gửi khiếu nại chính chủ và gỡ nhãn cảnh báo trong thời hạn 48 giờ làm việc | Module A — Xử lý khiếu nại<br>(`FR-5.3`, `U012`, `U013`) | Kiểm tra lưu băm SHA-256 số CCCD, thiết lập hạn xử lý 48 giờ làm việc và gỡ nhãn danh sách đen khi khiếu nại được chấp nhận.<br>Trạng thái: `Passed` (`test_tc27_tc28_tc29_tc30_report_moderation_outbox_retry_and_48h_dispute`). |
| TC-31 | Quản lý danh mục ngân hàng, mã BIN và mẫu nhận diện số tài khoản | Module A — Quản trị ngân hàng<br>(`FR-5.4`, `U014`) | Kiểm tra các thao tác thêm, xem, cập nhật và ngừng kích hoạt thông tin ngân hàng, mã BIN Napas và biểu thức nhận diện số tài khoản.<br>Trạng thái: `Passed` (`test_tc31_tc32_admin_banks_and_weight_sum_constraint`). |
| TC-32 | Hiệu chỉnh trọng số rủi ro và kiểm tra điều kiện tổng trọng số bằng 1,00 | Module A — Cấu hình tham số<br>(`FR-5.5`, `U015`) | Chấp nhận cập nhật và ghi nhật ký kiểm toán khi tổng 4 trọng số bằng 1,00; từ chối nếu tổng sai khác 1,00.<br>Trạng thái: `Passed` (`test_tc31_tc32_admin_banks_and_weight_sum_constraint`). |
| TC-33 | Khóa tài khoản gửi báo cáo rác và lưu nhật ký kiểm toán quản trị | Module A — Quản lý người dùng<br>(`FR-5.6`) | Kiểm tra khóa tạm (`suspended`) hoặc khóa vĩnh viễn (`banned`) tài khoản vi phạm kèm lưu vết đầy đủ trong nhật ký kiểm toán.<br>Trạng thái: `Passed` (`test_tc02_tc33_suspend_and_ban_user_blocks_login_with_audit_log`). |
| TC-34 | Hiển thị đồ thị liên kết thực thể và dải cảnh báo đòn tâm lý trên giao diện Web | Module C — Giao diện Web<br>(`FR-2`, `FR-3.4`, `U004`, `U009`) | Xác minh giao diện Web trực quan hóa cây liên kết $\le 3$ bước bằng Cytoscape.js, hiển thị kịch bản What-If và dải đòn tâm lý độc lập với nhãn màu.<br>Trạng thái: `Chờ kiểm thử giao diện (Web)`. |

<p align="center" id="bang-5"><em>Bảng 5 — Danh sách tổng hợp 34 ca kiểm thử hệ thống SmartGuard.</em></p>

---

<a id="32-dac-ta-cac-test-case"></a>

### 3.2. Đặc tả các test case

Mười ca kiểm thử trọng tâm đại diện cho toàn bộ các phân hệ nghiệp vụ và yêu cầu phi chức năng cốt lõi được đặc tả chi tiết dưới đây. Kết quả thực thi tự động phía máy chủ được ghi nhận từ bộ kiểm thử `python -m pytest backend/tests -q` (`56 passed, 1 warning in 6.01s`, Python 3.14.7, FastAPI `TestClient`).

<a id="tc-01"></a>

#### 3.2.1. TC-01 — Đăng ký, đăng nhập và phân quyền theo vai trò

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-01: Đăng ký, đăng nhập và phân quyền theo vai trò (`test_auth.py`, `test_pa03_pa04_full.py`) |
| Related Use case | U016, FR-0.1 |
| Context | Máy chủ FastAPI hoạt động bình thường; người dùng chưa đăng nhập thực hiện đăng ký tài khoản vai trò `user`, đăng nhập, truy xuất hồ sơ cá nhân và kiểm tra phân quyền truy cập nhóm API quản trị `/api/v1/admin/*`. |
| Input Data | 1) Đăng ký: `full_name="Trần Thị B"`, `phone="0987654321"`, `password="SecurePassword123"`, `role="user"`.<br>2) Đăng nhập hợp lệ: `phone="0912345678"`, `password="Password123@"`.<br>3) Đăng nhập sai mật khẩu: `password="WrongPassword"`.<br>4) Gọi `/api/v1/auth/me` không kèm header hoặc kèm token không hợp lệ.<br>5) Gọi `/api/v1/admin/configs` lần lượt bằng JWT vai trò `user` và JWT vai trò `admin`. |
| Expected Output | 1) Đăng ký thành công trả mã `201` (mật khẩu lưu dạng băm một chiều); trùng số điện thoại trả mã `400`.<br>2) Đăng nhập hợp lệ trả mã `200`, kèm `access_token` và `token_type="bearer"`.<br>3) Sai mật khẩu trả mã `401` (`INVALID_CREDENTIALS`).<br>4) Gọi `/me` thiếu hoặc sai token trả mã `401`.<br>5) Token `user` bị chặn với mã `403 Forbidden`; token `admin` truy cập thành công với mã `200`. |
| Test steps | 1. Gửi `POST /api/v1/auth/register` tạo tài khoản mới.<br>2. Gửi lại cùng số điện thoại để kiểm tra ràng buộc chống trùng.<br>3. Gửi `POST /api/v1/auth/login` với mật khẩu đúng và mật khẩu sai.<br>4. Gửi `GET /api/v1/auth/me` có và không có `Bearer <token>`.<br>5. Gửi yêu cầu tới `/api/v1/admin/configs` bằng JWT của `user` và JWT của `admin`. |
| Actual Output | `test_login_success`, `test_login_invalid_credentials`, `test_register_and_login_flow`, `test_me_unauthorized` và `test_admin_rbac_blocks_normal_user_jwt_and_allows_admin_jwt` đều trả đúng mã trạng thái `201`, `400`, `200`, `401`, `403` cùng cấu trúc JWT như kỳ vọng. |
| Result | Passed |

<p align="center" id="bang-6"><em>Bảng 6 — Đặc tả Test case TC-01.</em></p>

<a id="tc-05"></a>

#### 3.2.2. TC-05 — Giám sát cuộc gọi số lạ và kích hoạt cảnh báo đỏ + SOS

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-05: Giám sát cuộc gọi số lạ ngoài danh bạ và bật cảnh báo đỏ + SOS (`test_api.py`, `test_verification.py`) |
| Related Use case | U001, U003, FR-1.1, FR-1.3 |
| Context | Thiết bị nhận cuộc gọi từ số lạ; nhánh xử lý nhanh (Fast-Path) gọi `POST /api/v1/verify/entity` kiểm tra số điện thoại trên đồ thị và tính điểm tín nhiệm. |
| Input Data | `entity_type = "phone_number"`, `entity_value = "0987654321"` — số điện thoại có liên kết trực tiếp (1 bước) với báo cáo lừa đảo đã duyệt. |
| Expected Output | `success = true`, `risk_level = "CRITICAL"`, `credit_score < 25.0`, `trigger_sos = true`, `graph_depth = 1`, kèm thông điệp cảnh báo không nghe máy và không chuyển khoản. |
| Test steps | 1. Khởi tạo yêu cầu `VerifyEntityRequest(entity_type=PHONE, entity_value="0987654321")`.<br>2. Gọi `VerificationService.verify_single_entity()` và endpoint `POST /api/v1/verify/entity`.<br>3. Đối chiếu `credit_score`, `risk_level`, `trigger_sos` và `graph_depth`. |
| Actual Output | Phía máy chủ (Backend): `test_fast_path_verified_scam_phone` xác nhận `success=True`, `risk_level=CRITICAL`, `credit_score < 50.0` (quy tắc ghi đè nhánh `k=1` đặt `<= 15.0`), `trigger_sos=True`, `graph_depth=1`; `test_verify_entity_api_fast_path` trả mã `200`, `success=True`, `risk_level=CRITICAL`, `trigger_sos=True`.<br>Phía ứng dụng Android: Dịch vụ `SmartGuardCallScreeningService.kt` đã hoàn thiện theo đặc tả API, chờ kiểm thử trên thiết bị thật. |
| Result | Passed (Backend) / Chờ kiểm thử thiết bị (Android) |

<p align="center" id="bang-7"><em>Bảng 7 — Đặc tả Test case TC-05.</em></p>

<a id="tc-10"></a>

#### 3.2.3. TC-10 — Chuyển phát tín hiệu SOS khẩn cấp tới người bảo hộ

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-10: Liên kết người bảo hộ và kích hoạt SOS khẩn cấp (`test_endpoints_extra.py`) |
| Related Use case | U003, U016, FR-1.4, FR-4.2 |
| Context | Người dùng đã liên kết tài khoản người bảo hộ; phát sinh sự kiện nguy hiểm với điểm tín nhiệm `credit_score = 15.0 < 25` tại tọa độ TP.HCM. Tín hiệu `POST /api/v1/sos/trigger` được gửi ngay khi cờ `trigger_sos = true`. |
| Input Data | 1) `POST /api/v1/sos/link-guardian`: `user_phone="0912345678"`, `guardian_phone="0988776655"`, `relationship="Con trai"`.<br>2) `POST /api/v1/sos/trigger`: `user_id="0912345678"`, `suspicious_entity="1029384756"`, `credit_score=15.0`, `lat=10.762622`, `lng=106.682333`. |
| Expected Output | 1) Liên kết bảo hộ trả mã `200`, `guardians_count >= 1`.<br>2) Kích hoạt SOS trả mã `200`, `success = true`, kèm mã sự kiện `alert_id` và trạng thái chuyển phát `deliveries` tới người bảo hộ đã liên kết. |
| Test steps | 1. Gửi yêu cầu liên kết người bảo hộ qua `POST /api/v1/sos/link-guardian`.<br>2. Gửi yêu cầu kích hoạt SOS qua `POST /api/v1/sos/trigger` với `credit_score = 15.0`.<br>3. Xác minh phản hồi JSON chứa thông tin sự kiện SOS và danh sách người nhận cảnh báo. |
| Actual Output | `test_sos_and_nearby_alerts_flow` trả mã `200 OK`, `guardians_count >= 1`, `success=True` và ghi nhận đầy đủ sự kiện SOS tới người bảo hộ liên kết. |
| Result | Passed |

<p align="center" id="bang-8"><em>Bảng 8 — Đặc tả Test case TC-10.</em></p>

<a id="tc-12"></a>

#### 3.2.4. TC-12 — Thẩm định đa phương thức bài đăng trên nhánh phân tích sâu

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-12: Thẩm định bài đăng cho thuê trọ lừa đảo kết hợp văn bản, VietQR và pHash (`test_verification.py`) |
| Related Use case | U004, U005, U006, U007, FR-2.1, FR-2.3 |
| Context | Người dùng gửi bài đăng thuê trọ kèm liên kết mã VietQR và mã băm ảnh lên cổng kiểm chứng nhánh phân tích sâu (Deep-Path). Đường dẫn URL giả mạo được kiểm thử tách riêng tại TC-15 và TC-16. |
| Input Data | `content`: *"Cho thuê phòng trọ cao cấp Q10 full nội thất, giá rẻ bất ngờ chỉ 2tr. Đang có nhiều người hỏi xem phòng, yêu cầu cọc giữ phòng trước 1 triệu vào tài khoản."*<br>`qr_payloads`: `["https://img.vietqr.io/image/970422-1029384756-compact2.png"]`<br>`image_hashes`: `["a1b2c3d4e5f60718"]` |
| Expected Output | Hệ thống hợp nhất điểm phạt từ các kênh phân tích (NLP đòn tâm lý `URGENCY` + `DEPOSIT`, STK `1029384756` liên kết đồ thị đen, pHash trùng ảnh mẫu), trả về `risk_level = "CRITICAL"`, `trigger_sos = true`, `len(detected_patterns) >= 2` và `len(what_if_scenarios) == 3`. |
| Test steps | 1. Khởi tạo `VerifyPostRequest` với nội dung văn bản, chuỗi VietQR và pHash.<br>2. Gọi `VerificationService.verify_post()`.<br>3. Kiểm tra danh sách dấu hiệu phát hiện, kịch bản What-If, mức rủi ro và cờ SOS. |
| Actual Output | `test_deep_path_rental_scam_post_with_vietqr` trả về `success=True`, `risk_level=CRITICAL`, `trigger_sos=True`, phát hiện đủ mẫu vi phạm và sinh đúng 3 bước kịch bản What-If. |
| Result | Passed |

<p align="center" id="bang-9"><em>Bảng 9 — Đặc tả Test case TC-12.</em></p>

<a id="tc-13"></a>

#### 3.2.5. TC-13 — Giải mã VietQR chuẩn EMVCo Napas247 và tra cứu tài khoản

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-13: Giải mã URL VietQR và chuỗi TLV chuẩn EMVCo Napas247 (`test_vision.py`, `test_api.py`) |
| Related Use case | U007, FR-2.3, FR-2.6 |
| Context | Người dùng cung cấp đường dẫn ảnh VietQR hoặc chuỗi dữ liệu thô chuẩn EMVCo Napas247 để bóc tách mã BIN ngân hàng, số tài khoản thụ hưởng và số tiền trước khi tra cứu đồ thị. |
| Input Data | 1) URL VietQR: `"https://img.vietqr.io/image/970422-1029384756-compact2.png"`<br>2) Chuỗi EMVCo TLV đầy đủ (tag `38` dài 42 ký tự chứa sub-tag `01` Napas247, BIN `970422`, STK `1029384756` và tag `54` số tiền `100000`): `"00020138420010A00000072701240006970422011010293847565406100000"`<br>3) Chuỗi EMVCo TLV kiểm tra tag số tiền: `"0002015406100000"` |
| Expected Output | 1) Với URL: `is_valid = true`, `bank_bin = "970422"`, `account_number = "1029384756"`.<br>2) Với chuỗi TLV đầy đủ: `is_valid = true`, `bank_bin = "970422"`, `account_number = "1029384756"`, `amount = 100000.0`.<br>3) Với chuỗi TLV số tiền: `is_valid = true`, `amount = 100000.0`.<br>4) API `POST /api/v1/verify/vietqr` trả mã `200`. |
| Test steps | 1. Gọi `VisionService.parse_vietqr_tlv()` với URL VietQR.<br>2. Gọi `VisionService.parse_vietqr_tlv()` với chuỗi TLV đầy đủ và chuỗi TLV tag số tiền.<br>3. Gọi `POST /api/v1/verify/vietqr` kiểm tra phản hồi JSON và tra cứu tài khoản. |
| Actual Output | `test_vietqr_url_parsing`, `test_vietqr_emvco_tlv_parsing`, `test_vietqr_emvco_tlv_full_napas_parsing` và `test_verify_vietqr_api` giải mã chính xác mã BIN `970422`, số tài khoản `1029384756` và số tiền `100000.0`. |
| Result | Passed |

<p align="center" id="bang-10"><em>Bảng 10 — Đặc tả Test case TC-13.</em></p>

<a id="tc-17"></a>

#### 3.2.6. TC-17 — Kiểm tra giá trị biên thuật toán so khớp ảnh bằng pHash

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-17: Tính khoảng cách Hamming pHash 64-bit tại các giá trị biên $d = 10$ và $d = 11$ (`test_vision.py`, `test_pa03_pa04_full.py`, `test_endpoints_extra.py`) |
| Related Use case | U005, FR-2.2, NFR-2 |
| Context | So sánh mã băm tri giác 64-bit (16 ký tự hex) của ảnh tải lên với kho ảnh lừa đảo theo ngưỡng biên khoảng cách Hamming $d \le 10$ (độ tương đồng $\ge 84,4\%$) và kiểm tra từ chối tệp hỏng. |
| Input Data | 1) Cặp giống nhau ($d = 0$): `"a1b2c3d4e5f60718"` vs `"a1b2c3d4e5f60718"`.<br>2) Cặp sai 1 bit ($d = 1$): `"0000000000000001"` vs `"0000000000000000"` (`test_hamming_distance_one_bit`) và `"a1b2c3d4e5f60719"` vs `["a1b2c3d4e5f60718"]` (`test_evaluate_image_similarity_match`).<br>3) Cặp giá trị biên trùng ($d = 10$): `"00000000000003ff"` vs `["0000000000000000"]`.<br>4) Cặp giá trị biên không trùng ($d = 11$): `"00000000000007ff"` vs `["0000000000000000"]`.<br>5) Cặp khác hoàn toàn ($d = 64$): `"ffffffffffffffff"` vs `["0000000000000000"]`.<br>6) Tải ảnh PNG hợp lệ và tệp giả `b"not-an-image"` lên `POST /api/v1/verify/image-phash`. |
| Expected Output | 1) $d = 0$ và $d = 1$: nhận diện trùng khớp (`matched != None`, điểm phạt $> 90,0$).<br>2) Tại biên $d = 10$: nhận diện trùng khớp (`matched = "0000000000000000"`, điểm phạt $> 0$).<br>3) Tại biên $d = 11$ và $d = 64$: không trùng khớp (`matched = None`, điểm phạt $= 0,0$).<br>4) Ảnh PNG hợp lệ trả mã `200` kèm `calculated_phash` dài 16 ký tự; tệp hỏng bị từ chối với mã `400`. |
| Test steps | 1. Gọi `VisionService.hamming_distance()` và `evaluate_image_similarity()` cho 5 cặp hash.<br>2. Gửi yêu cầu multipart ảnh PNG hợp lệ và tệp byte lỗi tới `/api/v1/verify/image-phash`. |
| Actual Output | Cả 7 ca kiểm thử (`test_hamming_distance_identical`, `test_hamming_distance_one_bit`, `test_evaluate_image_similarity_match`, `test_evaluate_image_similarity_safe`, `test_tc17_phash_exact_boundary_10_vs_11_bits`, `test_verify_image_phash_multipart_upload`, `test_verify_image_phash_invalid_file_rejected`) đều đạt chính xác tại biên $d = 10$ và $d = 11$. |
| Result | Passed |

<p align="center" id="bang-11"><em>Bảng 11 — Đặc tả Test case TC-17.</em></p>

<a id="tc-18"></a>

#### 3.2.7. TC-18 — Phân loại đòn tâm lý và sinh kịch bản giả định What-If

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-18: Nhận diện 4 nhãn đòn tâm lý tiếng Việt, cộng điểm tổ hợp và sinh kịch bản What-If (`test_nlp.py`, `test_pa04_alignment.py`) |
| Related Use case | U004, U006, FR-2.4, FR-2.5 |
| Context | Bộ phân tích `NLPService` kiểm tra văn bản an toàn và các mẫu đại diện cho đầy đủ 4 nhóm đòn tâm lý (`URGENCY`, `DEPOSIT`, `COMMISSION`, `AUTHORITY`), đồng thời sinh chuỗi kịch bản giả định What-If tối thiểu 3 bước. |
| Input Data | 1) Văn bản thông thường không chứa dấu hiệu thúc ép hay chuyển tiền.<br>2) Mẫu thúc ép thời gian (`URGENCY`): *"Khẩn cấp trong 15 phút nữa tài khoản sẽ bị khóa..."*<br>3) Mẫu yêu cầu đặt cọc (`DEPOSIT`): *"Chuyển cọc giữ chỗ phòng trọ 1 triệu trước kẻo hết..."*<br>4) Mẫu hoa hồng nhiệm vụ (`COMMISSION`): *"Tuyển cộng tác viên việc nhẹ lương cao, nạp tiền làm nhiệm vụ nhận hoa hồng 20%..."*<br>5) Mẫu mạo danh quyền lực (`AUTHORITY`): *"Cơ quan công an thông báo lệnh bắt giữ liên quan vụ rửa tiền..."* |
| Expected Output | 1) Văn bản thông thường trả điểm phạt bằng `0` và danh sách đòn tâm lý rỗng.<br>2) Mỗi mẫu vi phạm nhận diện đúng nhãn tương ứng trong tập `{URGENCY, DEPOSIT, COMMISSION, AUTHORITY}`; khi xuất hiện từ 2 đòn trở lên thì cộng điểm combo `8` cho mỗi đòn tăng thêm (tối đa `100`).<br>3) `WhatIfGenerator` sinh chuỗi kịch bản giả định tối thiểu 3 bước. |
| Test steps | 1. Truyền văn bản an toàn và các mẫu đại diện cho 4 đòn tâm lý vào `NLPService.classify_tactics()` và `analyze_text_manipulation()`.<br>2. Kiểm tra nhãn đòn tâm lý, điểm phạt tổ hợp và số bước kịch bản What-If. |
| Actual Output | `test_classify_tactics_four_labels_and_combo` cùng `test_safe_normal_text`, `test_rental_deposit_scam_detection`, `test_recruitment_task_scam_detection`, `test_authority_impersonation_detection` nhận diện chính xác cả 4 nhãn đòn tâm lý và sinh đủ 3 bước kịch bản What-If. |
| Result | Passed |

<p align="center" id="bang-12"><em>Bảng 12 — Đặc tả Test case TC-18.</em></p>

<a id="tc-22"></a>

#### 3.2.8. TC-22 — Truy vấn đường đi ngắn nhất trên đồ thị trong 3 bước

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-22: Truy vấn liên kết trực tiếp, gián tiếp và xuất cây đồ thị thực thể (`test_graph.py`, `test_endpoints_extra.py`) |
| Related Use case | U008, U009, FR-3.2, FR-3.4, NFR-1 |
| Context | Truy vấn đường đi từ số điện thoại hoặc số tài khoản tới nút vi phạm trong phạm vi tối đa 3 bước trên đồ thị thực thể và trả cấu trúc nút/cạnh cho giao diện trực quan hóa Cytoscape.js. |
| Input Data | 1) SĐT vi phạm trực tiếp (1 bước): `"0987654321"`.<br>2) SĐT rác liên kết gián tiếp (2 bước): `"0909112233"`.<br>3) SĐT sạch (0 liên kết): `"0911999888"`.<br>4) API `GET /api/v1/graph/entity-tree` cho STK `"1029384756"` (`max_depth=3`) và SĐT lạ `"0999888777"`. |
| Expected Output | 1) `"0987654321"` trả `penalty = 100.0`, `depth = 1`.<br>2) `"0909112233"` trả `penalty = 80.0`, `depth = 2`.<br>3) `"0911999888"` trả `penalty = 0.0`, `depth = 0`, `reason = None`.<br>4) API cây đồ thị của `"1029384756"` có `>= 3` nút và `>= 2` cạnh; `"0999888777"` có 1 nút với `is_violation = false`. |
| Test steps | 1. Gọi `GraphService.query_entity_risk()` cho 3 số điện thoại.<br>2. Gọi `GET /api/v1/graph/entity-tree` cho 2 thực thể và kiểm tra cấu trúc `nodes`/`edges`. |
| Actual Output | `test_graph_direct_scam_phone`, `test_graph_indirect_burner_sim`, `test_graph_safe_clean_phone`, `test_graph_entity_tree_known_syndicate` và `test_graph_entity_tree_unknown_entity` trả đúng độ sâu, điểm phạt và cấu trúc đồ thị nút/cạnh. |
| Result | Passed |

<p align="center" id="bang-13"><em>Bảng 13 — Đặc tả Test case TC-22.</em></p>

<a id="tc-25"></a>

#### 3.2.9. TC-25 — Kiểm tra giá trị biên thang điểm tín nhiệm và phân tầng rủi ro

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-25: Tính điểm tín nhiệm bằng `ScoringService.calculate_score()` tại các mốc biên `80, 79, 50, 49, 25, 24` (`test_scoring.py`) |
| Related Use case | U008, FR-3.3, FR-3.5 |
| Context | Kiểm chứng công thức $P = 0{,}40 \cdot S_g + 0{,}25 \cdot S_p + 0{,}20 \cdot S_s + 0{,}15 \cdot S_i$ và $CS = 100 - \min(100, P)$ trên lớp `ScoringService.calculate_score(s_g, s_p, s_s, s_i)` (giữ `s_g < 100` và `graph_depth = 0` để cô lập kiểm tra ngưỡng phân tầng). |
| Input Data | 1) Biên trên mức An toàn: `(50, 0, 0, 0)` ($P = 20,0$).<br>2) Biên trên mức Thận trọng: `(52.5, 0, 0, 0)` ($P = 21,0$).<br>3) Biên dưới mức Thận trọng: `(80, 72, 0, 0)` ($P = 50,0$).<br>4) Biên trên mức Nguy cơ cao: `(80, 76, 0, 0)` ($P = 51,0$).<br>5) Biên dưới mức Nguy cơ cao: `(90, 100, 70, 0)` ($P = 75,0$).<br>6) Biên trên mức Cực kỳ nguy hiểm: `(90, 100, 75, 0)` ($P = 76,0$). |
| Expected Output | 1) `(80.0, "SAFE", trigger_sos=false)`<br>2) `(79.0, "CAUTION", trigger_sos=false)`<br>3) `(50.0, "CAUTION", trigger_sos=false)`<br>4) `(49.0, "HIGH_RISK", trigger_sos=false)`<br>5) `(25.0, "HIGH_RISK", trigger_sos=false)`<br>6) `(24.0, "CRITICAL", trigger_sos=true)` |
| Test steps | 1. Gọi trực tiếp `ScoringService.calculate_score()` với lần lượt 6 bộ đầu vào tại các mốc biên.<br>2. Đối chiếu điểm tín nhiệm $CS$, nhãn phân tầng rủi ro và cờ `trigger_sos`. |
| Actual Output | `test_exact_credit_score_boundaries` trong `backend/tests/test_scoring.py` đạt cả 6 mốc biên: `80.0 SAFE (False)`, `79.0 CAUTION (False)`, `50.0 CAUTION (False)`, `49.0 HIGH_RISK (False)`, `25.0 HIGH_RISK (False)` và `24.0 CRITICAL (True)`. |
| Result | Passed |

<p align="center" id="bang-14"><em>Bảng 14 — Đặc tả Test case TC-25.</em></p>

<a id="tc-26"></a>

#### 3.2.10. TC-26 — Gửi báo cáo tố cáo kèm ảnh biên lai ủy nhiệm chi

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-26: Gửi báo cáo tố cáo kèm ảnh minh chứng và truy vấn lại danh sách (`test_endpoints_extra.py`) |
| Related Use case | U010, FR-5.1 |
| Context | Người dùng gửi tố cáo một số tài khoản ngân hàng lừa đảo cọc phòng trọ kèm ảnh biên lai PNG qua biểu mẫu multipart. |
| Input Data | `POST /api/v1/reports/submit`: `entity_type="bank_account"`, `entity_value="1029384756"`, `incident_type="DEPOSIT_SCAM"`, `description="Thuê phòng trọ chuyển cọc xong chặn Zalo"`, `files={"evidence_image": ("receipt.png", png_bytes, "image/png")}`. |
| Expected Output | Trả mã `201`, bản ghi mới có trạng thái `PENDING_VERIFICATION`, tính sẵn `evidence_phash` dài 16 ký tự hex và xuất hiện trong danh sách trả về của `GET /api/v1/reports`. |
| Test steps | 1. Gửi `POST /api/v1/reports/submit` kèm dữ liệu biểu mẫu và tệp ảnh PNG.<br>2. Kiểm tra mã `201`, trạng thái bản ghi và độ dài `evidence_phash`.<br>3. Gọi `GET /api/v1/reports` xác nhận `report_id` vừa tạo có mặt trong danh sách. |
| Actual Output | `test_submit_and_list_reports` trả mã `201`, `status == "PENDING_VERIFICATION"`, `len(evidence_phash) == 16` và tìm thấy `report_id` trong `GET /api/v1/reports`. |
| Result | Passed |

<p align="center" id="bang-15"><em>Bảng 15 — Đặc tả Test case TC-26.</em></p>
