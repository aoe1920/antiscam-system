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

*Thành phố Hồ Chí Minh, ngày 08 tháng 12 năm 2026*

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

Kiểm thử nhằm xác minh hệ thống SmartGuard hoạt động đúng với các đặc tả yêu cầu (`FR-0.1` đến `FR-5.6`, `NFR-1` đến `NFR-8`) và thiết kế kiến trúc đã thống nhất, bảo đảm sự phối hợp chính xác giữa ứng dụng Android, ứng dụng web, máy chủ xử lý và hai cơ sở dữ liệu trước khi nghiệm thu. 

Các mục tiêu cụ thể gồm:

- Xác thực và bảo hộ gia đình: Kiểm tra luồng xác thực, phân quyền hai vai trò (`user`, `admin`) và thiết lập quan hệ bảo hộ gia đình hai chiều.

- Giám sát chủ động trên Android: Đánh giá khả năng giám sát cuộc gọi từ số lạ ngoài danh bạ, bóc tách thực thể từ thông báo và gửi cảnh báo khẩn cấp SOS trên ứng dụng Android.

- Thẩm định bài đăng đa phương thức: Kiểm tra độ chính xác của toàn bộ chuỗi phân tích:
  * Tiếp nhận đa dạng đầu vào (văn bản, đường dẫn, hình ảnh, clipboard).
  * Trích xuất thực thể tiếng Việt và giải mã VietQR / mã QR.
  * Kiểm tra độ an toàn đường dẫn và so khớp hình ảnh qua mã băm tri giác.
  * Phân loại đòn tâm lý, sinh kịch bản giả định What-If và lưu vết lịch sử kiểm chứng.

- Lõi đồ thị và tính điểm tín nhiệm: Kiểm chứng các quy tắc xử lý cốt lõi:
  * Nạp thực thể và truy vấn đường đi ngắn nhất trong phạm vi tối đa 3 bước trên đồ thị Neo4j.
  * Công thức tính điểm tín nhiệm, quy tắc sàn nhãn và quy tắc ghi đè mức rủi ro nghiêm trọng.
  * Hiển thị cây giải trình bằng chứng.

- Cộng đồng và quản trị hệ thống: Kiểm tra đầy đủ các quy trình nghiệp vụ:
  * Tố cáo kèm biên lai chuyển khoản, kiểm duyệt báo cáo và đồng bộ dữ liệu sang đồ thị.
  * Phát sóng cảnh báo theo khu vực bán kính 3 km.
  * Xử lý khiếu nại chính chủ trong 48 giờ làm việc và các chức năng quản trị.

- Yêu cầu phi chức năng: Đánh giá hiệu năng phản hồi, quyền riêng tư dữ liệu cá nhân và khả năng chuyển sang phương án dự phòng khi dịch vụ bên ngoài gặp sự cố.

---

<a id="22-pham-vi-kiem-thu"></a>

### 2.2. Phạm vi kiểm thử

Phạm vi kiểm thử bao phủ toàn bộ 4 phân hệ chức năng đã phân công trong đồ án:

| Phân hệ | Nội dung kiểm thử trọng tâm |
| :--- | :--- |
| Module A<br>*— Tài khoản, tố cáo và quản trị* | • Đăng ký, đăng nhập, phân quyền vai trò và liên kết người bảo hộ.<br>• Chuyển phát tín hiệu SOS qua FCM và phát sóng cảnh báo khu vực bán kính 3 km.<br>• Tiếp nhận báo cáo kèm biên lai ngân hàng, kiểm duyệt và đồng bộ dữ liệu sang Neo4j.<br>• Xử lý khiếu nại chính chủ trong 48 giờ làm việc.<br>• Quản lý danh mục ngân hàng, hiệu chỉnh tham số rủi ro, khóa tài khoản vi phạm và ghi nhật ký kiểm toán. |
| Module B<br>*— Lõi đồ thị và chấm điểm* | • Điều phối kiểm chứng nhánh nhanh và nhánh phân tích sâu.<br>• Giải mã chuỗi VietQR chuẩn EMVCo Napas247 và phân loại ảnh QR.<br>• Chuẩn hóa và kiểm tra tên miền; tính khoảng cách Hamming pHash.<br>• Nhận diện 4 đòn tâm lý và sinh chuỗi kịch bản What-If.<br>• Nạp dữ liệu và truy vấn liên kết $\le 3$ bước trên Neo4j; tính điểm tín nhiệm và phân tầng mức độ rủi ro. |
| Module C<br>*— Ứng dụng web* | • Cổng kiểm chứng văn bản, đường dẫn, hình ảnh, clipboard và mã QR.<br>• Hiển thị cây giải trình điểm phạt, dải cảnh báo đòn tâm lý và lịch sử kiểm chứng.<br>• Trực quan hóa mạng lưới liên kết thực thể bằng Cytoscape.js và bản đồ cảnh báo khu vực.<br>• Biểu mẫu gửi tố cáo/khiếu nại và trang quản trị hệ thống. |
| Module D<br>*— Ứng dụng Android* | • Giám sát cuộc gọi số lạ ngoài danh bạ qua `CallScreeningService`.<br>• Lắng nghe và bóc tách số tài khoản, số điện thoại, đường dẫn từ thông báo Zalo, Messenger, SMS, Email qua `NotificationListenerService`.<br>• Hiển thị biểu ngữ cảnh báo đỏ đè màn hình, phát âm thanh cảnh báo và kích hoạt SOS khi gặp rủi ro nghiêm trọng.<br>• Nhận thông báo đẩy SOS/cảnh báo khu vực qua FCM; tra cứu nhanh, quét QR bằng camera và xem lịch sử tra cứu. |

<p align="center" id="bang-2"><em>Bảng 2 — Phạm vi kiểm thử theo bốn phân hệ chức năng.</em></p>

> Ngoài phạm vi kiểm thử: Không kiểm thử trên hệ điều hành iOS, không kiểm thử giao dịch ngoại hối/tiền mã hóa và không thực hiện thao tác phong tỏa tài khoản ngân hàng thực tế.

---

<a id="23-phuong-phap-kiem-thu"></a>

### 2.3. Phương pháp kiểm thử

Nhóm áp dụng kết hợp các phương pháp kiểm thử sau:

- Kiểm thử đơn vị:  
  Kiểm tra độc lập các hàm xử lý cốt lõi phía máy chủ bằng `pytest`, bao gồm công thức tính điểm tín nhiệm, quy tắc sàn nhãn theo đòn tâm lý, quy tắc ghi đè mức `CRITICAL`, phép đo khoảng cách Hamming pHash, giải mã VietQR và kiểm tra ràng buộc tổng trọng số.

- Kiểm thử tích hợp:  
  Kiểm tra giao tiếp REST API giữa ứng dụng khách và máy chủ FastAPI, tính toàn vẹn giao dịch trên PostgreSQL, cơ chế đồng bộ dữ liệu từ PostgreSQL sang Neo4j khi duyệt báo cáo hoặc xử lý khiếu nại, cùng khả năng xử lý ngoại lệ khi các dịch vụ ngoài (Google Safe Browsing, Gemini 2.5 Flash, FCM) gặp lỗi hoặc quá thời gian chờ.

- Kiểm thử hệ thống:  
  Thực hiện kiểm thử đầu cuối trên các kịch bản nghiệp vụ hoàn chỉnh:
  * Luồng nhận cuộc gọi lạ đến khi phát cảnh báo SOS tới người bảo hộ.
  * Luồng kiểm chứng bài đăng chứa ảnh, VietQR và kịch bản thao túng tâm lý.
  * Luồng tố cáo kèm biên lai, kiểm duyệt và khiếu nại gỡ nhãn.

- Kiểm thử biên và ngoại lệ:  
  Kiểm tra các giá trị tại ngưỡng quyết định (khoảng cách Hamming $d = 10$ và $d = 11$; biên 3 bước và 4 bước trên đồ thị; các mốc điểm tín nhiệm $80, 79, 50, 49, 25, 24$) và các tình huống đầu vào không hợp lệ (thiếu biên lai tố cáo, ảnh QR hỏng, mất kết nối mạng).

- Kiểm thử hiệu năng, quyền riêng tư và độ chính xác:  
  Đo thời gian truy vấn đồ thị, thời gian phản hồi cảnh báo cuộc gọi/SOS, đối chiếu tỷ lệ nhận diện chính xác thực thể/mã QR trên tập mẫu gán nhãn và xác minh ứng dụng Android không gửi nội dung hội thoại cá nhân về máy chủ.

---

<a id="24-moi-truong-va-du-lieu-kiem-thu"></a>

### 2.4. Môi trường và dữ liệu kiểm thử

Môi trường kiểm thử:

| Thành phần | Môi trường / Công cụ sử dụng |
| :--- | :--- |
| Ứng dụng di động (Module D) | Thiết bị chạy Android 8.0 trở lên, RAM tối thiểu 2 GB. |
| Ứng dụng web (Module C) | • Trình duyệt Chrome, Edge, Firefox kết nối Internet.<br>• Ứng dụng Next.js 14 triển khai trên Vercel. |
| Máy chủ nghiệp vụ (Module A, B) | Python 3.11, FastAPI đóng gói Docker (triển khai trên Render/Railway hoặc chạy cục bộ qua Docker Compose). |
| Cơ sở dữ liệu quan hệ & lưu trữ | PostgreSQL 16 và kho lưu trữ tệp trên Supabase. |
| Cơ sở dữ liệu đồ thị | Neo4j 5 trên Neo4j Aura. |
| Dịch vụ bên ngoài | Firebase Cloud Messaging, Google Safe Browsing, Gemini 2.5 Flash. |
| Công cụ kiểm thử | Android Studio, Visual Studio Code, `pytest`, công cụ kiểm thử API. |

<p align="center" id="bang-3"><em>Bảng 3 — Môi trường và công cụ phục vụ kiểm thử.</em></p>

Dữ liệu kiểm thử:

- Dữ liệu chức năng và biên:
  * Tài khoản người dùng thường, tài khoản quản trị viên và cặp tài khoản liên kết bảo hộ.
  * Danh sách số điện thoại, số tài khoản ngân hàng, tài khoản mạng xã hội và tên miền hợp lệ lẫn vi phạm.
  * Các mẫu ảnh gốc và ảnh đã cắt xén/nén để kiểm tra ngưỡng pHash.
  * Hồ sơ báo cáo kèm ảnh biên lai ủy nhiệm chi và hồ sơ khiếu nại kèm ảnh CCCD.

- Dữ liệu đồ thị mẫu:  
  Tập dữ liệu mô phỏng trên Neo4j gồm 1.150 nút phục vụ kiểm thử truy vấn đa bước và đo thời gian phản hồi:
  * `PhoneNumber`: 300 nút
  * `BankAccount`: 300 nút
  * `SocialProfile`: 150 nút
  * `Domain`: 50 nút
  * `ImageHash`: 100 nút
  * `ScamReport`: 200 nút
  * `User`: 50 nút

- Dữ liệu đánh giá độ chính xác:
  * Tập kiểm thử độc lập gồm tối thiểu 200 bài đăng và 100 ảnh mã QR được gán nhãn thủ công để đo độ chính xác bóc tách thực thể và giải mã QR.
  * Tập tối thiểu 300 bài đăng tiếng Việt thực tế để đánh giá bộ phân loại đòn tâm lý.

---

<a id="25-tieu-chi-danh-gia-va-nghiem-thu"></a>

### 2.5. Tiêu chí đánh giá và nghiệm thu

Hệ thống đạt yêu cầu kiểm thử khi đáp ứng đồng thời các tiêu chí sau:

| Hạng mục đánh giá | Tiêu chí đạt yêu cầu |
| :--- | :--- |
| Mức độ hoàn thành test case | • Toàn bộ test case trong danh sách được thực thi.<br>• 100% các test case trọng tâm đạt trạng thái `Passed` và không còn lỗi nghiêm trọng làm gián đoạn luồng nghiệp vụ chính. |
| Hiệu năng phản hồi (`NFR-1`) | • Nhánh kiểm tra cuộc gọi lạ hoàn tất dưới 500 ms.<br>• Thời gian từ lúc phát hiện rủi ro đến khi hiển thị cảnh báo và đẩy yêu cầu SOS tới FCM dưới 1 giây.<br>• Truy vấn đồ thị tối đa 3 bước trên tập tối thiểu 1.000 nút dưới 500 ms. |
| Độ chính xác nhận diện (`NFR-2`) | • Tỷ lệ trích xuất thực thể định danh tiếng Việt và giải mã mã QR/VietQR đạt $\ge 90\%$.<br>• So khớp ảnh pHash 64-bit áp dụng chính xác ngưỡng khoảng cách Hamming $d \le 10$. |
| Quyền riêng tư (`NFR-3`) | • Ứng dụng Android không lưu trữ hoặc truyền tải nội dung tin nhắn, âm thanh cuộc gọi cá nhân về máy chủ.<br>• Toàn bộ giao tiếp qua HTTPS/JSON. |
| Độ tin cậy và dự phòng (`NFR-6`) | Hệ thống không dừng hoạt động khi mất kết nối mạng hoặc khi Gemini 2.5 Flash, Google Safe Browsing gặp sự cố. |
| Quy tắc nghiệp vụ (`FR-2`, `FR-3`, `FR-5`) | • Mô phỏng What-If sinh tối thiểu 3 bước.<br>• Cảnh báo khu vực phát đúng phạm vi bán kính 3 km.<br>• Báo cáo tố cáo bắt buộc có biên lai chuyển khoản.<br>• Khiếu nại chính chủ được xử lý trong tối đa 48 giờ làm việc. |

<p align="center" id="bang-4"><em>Bảng 4 — Tiêu chí đánh giá và nghiệm thu hệ thống.</em></p>

---

<a id="3-test-case"></a>

## 3. TEST CASE

<a id="31-danh-sach-cac-test-case"></a>

### 3.1. Danh sách các test case

Danh sách dưới đây tổng hợp 34 ca kiểm thử bao quát toàn bộ yêu cầu chức năng (`FR-0.1` đến `FR-5.6`), ca sử dụng (`U001` đến `U016`) và yêu cầu phi chức năng (`NFR-1` đến `NFR-8`) của hệ thống, bao gồm cả các trường hợp hợp lệ, ngoại lệ và giá trị biên. 

| STT | Tên test case | Đối tượng test | Ý nghĩa |
| :--- | :--- | :--- | :--- |
| TC-01 | Đăng ký, đăng nhập và phân quyền theo vai trò | Module A — Xác thực người dùng<br>(`FR-0.1`, `U016`) | • Kiểm tra đăng ký tài khoản mặc định vai trò `user` và mã hóa mật khẩu `bcrypt`.<br>• Xác minh cấp token JWT và phân quyền đúng giữa người dùng và quản trị viên. |
| TC-02 | Từ chối truy cập đối với tài khoản bị khóa tạm hoặc khóa vĩnh viễn | Module A — Quản lý tài khoản<br>(`FR-0.1`, `FR-5.6`) | Kiểm tra trường hợp ngoại lệ khi tài khoản có trạng thái `suspended` hoặc `banned` thực hiện đăng nhập và gọi API. |
| TC-03 | Thiết lập liên kết người bảo hộ gia đình hai chiều | Module A — Liên kết bảo hộ<br>(`FR-0.2`, `U016`) | Kiểm tra người được bảo hộ gửi yêu cầu liên kết qua mã định danh hoặc mã QR và người bảo hộ xác nhận chấp nhận thành công. |
| TC-04 | Kiểm tra ngoại lệ khi tự liên kết bảo hộ hoặc liên kết trùng lặp | Module A — Ràng buộc bảo hộ<br>(`FR-0.2`) | Đảm bảo hệ thống từ chối khi người dùng nhập mã của chính mình hoặc tạo trùng cặp liên kết bảo hộ đã tồn tại. |
| TC-05 | Giám sát cuộc gọi số lạ ngoài danh bạ và bật cảnh báo đỏ + SOS | Module D & B — `CallScreeningService`<br>(`FR-1.1`, `FR-1.3`, `U001`, `U003`) | • Kiểm tra số lạ có điểm tín nhiệm $< 25$ (hoặc nối tới báo cáo vi phạm $\le 3$ bước).<br>• Xác minh hiển thị biểu ngữ đỏ đè màn hình, phát âm thanh cảnh báo và gửi yêu cầu SOS dưới 1 giây. |
| TC-06 | Bỏ qua kiểm tra đối với cuộc gọi từ số đã lưu trong danh bạ | Module D — `CallScreeningService`<br>(`FR-1.1`, `U001`) | Đảm bảo ứng dụng không gửi truy vấn tra cứu lên máy chủ và không làm trễ cuộc gọi khi số gọi đến nằm trong danh bạ. |
| TC-07 | Xử lý cuộc gọi lạ khi mất kết nối mạng hoặc bật chế độ im lặng | Module D — Ứng dụng Android<br>(`FR-1.1`, `FR-1.3`, `U001`) | • Kiểm tra việc dùng danh sách đen cục bộ và gắn nhãn chưa xác thực khi ngoại tuyến.<br>• Xác minh hiển thị cảnh báo trực quan và phát âm thanh theo quyền hệ điều hành cho phép khi máy im lặng. |
| TC-08 | Bóc tách số tài khoản, số điện thoại từ thông báo và bảo vệ quyền riêng tư | Module D — `NotificationListenerService`<br>(`FR-1.2`, `NFR-3`, `U002`) | • Kiểm tra chỉ trích xuất chuỗi khớp định dạng số tài khoản (8–16 chữ số) hoặc số điện thoại (10 chữ số) từ thông báo Zalo, Messenger, SMS, Email.<br>• Đảm bảo không gửi nội dung hội thoại về máy chủ. |
| TC-09 | Bỏ qua thông báo thông thường không chứa thực thể định danh thanh toán | Module D — `NotificationListenerService`<br>(`FR-1.2`, `U002`) | Đảm bảo tin nhắn trò chuyện thông thường không chứa số tài khoản, số điện thoại hay đường dẫn không bị kích hoạt cảnh báo nhầm. |
| TC-10 | Chuyển phát tín hiệu SOS khẩn cấp tới người bảo hộ qua FCM | Module A — `SOSService`<br>(`FR-1.4`, `FR-4.2`, `U003`) | • Kiểm tra kích hoạt SOS khi cuộc gọi nguy hiểm ($CS < 25$) được nghe máy hoặc kéo dài trên 10 giây, khi thực thể bị ghi đè mức `CRITICAL` do liên kết đồ thị $\le 3$ bước, hoặc khi người dùng bấm nút SOS thủ công.<br>• Xác minh máy chủ lưu sự kiện và đẩy thông báo qua FCM tới người bảo hộ trong dưới 1 giây. |
| TC-11 | Xử lý chuyển phát thông báo SOS khi thiết bị người bảo hộ ngoại tuyến | Module A & D — Dịch vụ đẩy FCM<br>(`U003`) | • Kiểm tra thông điệp SOS được FCM lưu giữ và phân phối lại khi thiết bị người bảo hộ kết nối lại mạng.<br>• Ghi nhận trạng thái thất bại nếu mã thiết bị hết hạn. |
| TC-12 | Tiếp nhận đa phương thức và trích xuất thực thể định danh tiếng Việt | Module B & C — Cổng tiếp nhận & NER<br>(`FR-2.1`, `FR-2.3`, `NFR-2`, `U004`) | • Kiểm tra tiếp nhận đồng thời văn bản, đường dẫn, hình ảnh và nội dung dán từ clipboard.<br>• Bóc tách chính xác số điện thoại, số tài khoản, mã đơn vị và tài khoản mạng xã hội với độ chính xác $\ge 90\%$. |
| TC-13 | Giải mã mã thanh toán VietQR chuẩn EMVCo Napas247 và tra cứu tài khoản | Module B — `VisionService`<br>(`FR-2.3`, `FR-2.6`, `U007`) | Kiểm tra giải mã ảnh QR bằng OpenCV và pyzbar, trích xuất chính xác mã BIN ngân hàng và số tài khoản thụ hưởng với độ chính xác $\ge 90\%$. |
| TC-14 | Từ chối ảnh tải lên không chứa mã QR hoặc mã QR bị hỏng | Module B — `VisionService`<br>(`FR-2.6`, `U004`) | Kiểm tra trường hợp ngoại lệ khi ảnh không thể giải mã QR: hệ thống báo ảnh không hợp lệ và yêu cầu tải lại mà không phát sinh lỗi máy chủ. |
| TC-15 | Kiểm tra độ an toàn của đường dẫn và nhận diện tên miền giả mạo | Module B — Bộ kiểm tra URL<br>(`FR-2.7`, `U007`) | Kiểm tra chuẩn hóa URL, đối chiếu danh sách tên miền độc hại cục bộ kết hợp Google Safe Browsing để phát hiện trang giả mạo ngân hàng hoặc rút gọn link nguy hiểm. |
| TC-16 | Dự phòng kiểm tra đường dẫn khi Google Safe Browsing gặp sự cố | Module B — Kiểm tra URL dự phòng<br>(`FR-2.7`, `NFR-6`) | Đảm bảo khi dịch vụ Google Safe Browsing lỗi hoặc quá thời gian chờ, hệ thống vẫn đối chiếu danh sách đen cục bộ và ghi chú kết quả chưa đầy đủ. |
| TC-17 | Kiểm tra giá trị biên thuật toán so khớp ảnh bằng mã băm pHash | Module B — `VisionService`<br>(`FR-2.2`, `NFR-2`, `U005`) | Kiểm tra ngưỡng khoảng cách Hamming của pHash 64-bit:<br>• Ảnh biến đổi có $d = 10$ được xác định trùng lặp kho ảnh gian lận.<br>• Ảnh có $d = 11$ được tính là không trùng. |
| TC-18 | Phân loại đòn tâm lý bằng PhoBERT và sinh kịch bản giả định What-If | Module B — `NLPService` & What-If<br>(`FR-2.4`, `FR-2.5`, `U004`, `U006`) | • Kiểm tra nhận diện đúng 4 đòn tâm lý (`URGENCY`, `DEPOSIT`, `COMMISSION`, `AUTHORITY`).<br>• Xác minh gọi Gemini 2.5 Flash sinh chuỗi kịch bản giả định tối thiểu 3 bước. |
| TC-19 | Chuyển sang phương án dự phòng cục bộ khi PhoBERT hoặc Gemini gặp lỗi | Module B — Xử lý dự phòng AI<br>(`NFR-6`, `U004`) | • Bộ phân loại văn bản tự động chuyển sang mô hình tuyến tính (TF-IDF + LinearSVC) khi PhoBERT lỗi/timeout.<br>• Bộ sinh What-If chuyển sang mẫu quy tắc khi Gemini lỗi hoặc quá thời gian chờ. |
| TC-20 | Áp dụng quy tắc sàn nhãn rủi ro theo số lượng đòn tâm lý phát hiện được | Module B — `ScoringService`<br>(`FR-2.4`, `FR-3.5`) | Kiểm tra khi đồ thị không có liên kết vi phạm:<br>• Văn bản có 1 đòn tâm lý thì nhãn tối thiểu là `CAUTION`.<br>• Có từ 2 đòn trở lên thì tối thiểu là `HIGH_RISK` (không tự đẩy lên `CRITICAL`). |
| TC-21 | Lưu vết và tra cứu lịch sử các lần kiểm chứng của người dùng | Module A, C & D — Lịch sử kiểm chứng<br>(`FR-2.8`, `U004`, `U007`) | Kiểm tra hệ thống lưu đầy đủ kết quả điểm số, phân rã điểm phạt và thực thể đã kiểm chứng vào cơ sở dữ liệu để người dùng xem lại trên Web và Android. |
| TC-22 | Truy vấn đường đi ngắn nhất trên Neo4j trong 3 bước và xuất cây giải trình | Module B — `GraphService`<br>(`FR-3.2`, `FR-3.4`, `NFR-1`, `U008`, `U009`) | • Kiểm tra truy vấn Cypher tìm liên kết tới báo cáo đã duyệt trong phạm vi tối đa 3 bước dưới 500 ms trên tập mẫu 1.150 nút.<br>• Xuất đầy đủ cây phân rã 4 điểm phạt. |
| TC-23 | Truy vấn thực thể chưa từng bị báo cáo và không có liên kết vi phạm | Module B — `GraphService`<br>(`FR-3.2`, `U008`) | Đảm bảo số điện thoại hoặc tài khoản chưa có liên kết tới nút vi phạm trong phạm vi truy vấn trả về điểm phạt đồ thị $S_g = 0$, và xếp loại mức `SAFE` khi không phát sinh các điểm phạt thành phần khác. |
| TC-24 | Kiểm tra quy tắc ghi đè mức CRITICAL tại biên 3 bước và bỏ qua ở bước thứ 4 | Module B — `ScoringService` & `GraphService`<br>(`FR-3.2`, `FR-3.3`) | • Thực thể nối tới báo cáo vi phạm trong phạm vi tối đa 3 bước bị ghi đè nhãn `CRITICAL` và bật cờ SOS bất kể điểm tín nhiệm.<br>• Thực thể cách 4 bước không bị tính phạt đồ thị. |
| TC-25 | Kiểm tra các giá trị biên của thang điểm tín nhiệm và phân tầng nhãn rủi ro | Module B — `ScoringService`<br>(`FR-3.3`, `FR-3.5`) | Kiểm tra công thức tính điểm và ánh xạ chính xác 4 mức rủi ro tại các ngưỡng biên:<br>• 80–100 (`SAFE`)<br>• 50–79 (`CAUTION`)<br>• 25–49 (`HIGH_RISK`)<br>• 0–24 (`CRITICAL`) |
| TC-26 | Gửi báo cáo tố cáo kèm ảnh biên lai ủy nhiệm chi ngân hàng | Module A & C — Cổng tố cáo<br>(`FR-5.1`, `U010`) | Kiểm tra biểu mẫu tiếp nhận thông tin vụ việc, lưu ảnh chứng từ ủy nhiệm chi lên kho lưu trữ và tạo bản ghi báo cáo ở trạng thái chờ duyệt (`PENDING`). |
| TC-27 | Từ chối tiếp nhận báo cáo tố cáo thiếu ảnh biên lai chuyển tiền | Module A — Kiểm tra đầu vào tố cáo<br>(`FR-5.1`, `U010`) | Kiểm tra trường hợp ngoại lệ khi người dùng gửi tố cáo không đính kèm tối thiểu 1 ảnh biên lai ủy nhiệm chi ngân hàng hợp lệ: hệ thống từ chối tiếp nhận. |
| TC-28 | Kiểm duyệt báo cáo, nạp đồ thị Neo4j và phát sóng cảnh báo khu vực 3 km | Module A & B — Kiểm duyệt & phát sóng<br>(`FR-3.1`, `FR-4.1`, `FR-5.2`, `U011`, `U013`) | • Khi quản trị viên duyệt báo cáo, hệ thống nạp nút và cạnh vào Neo4j mà không tạo trùng.<br>• Đẩy cảnh báo tới người dùng trong bán kính 3 km hoặc cùng nhóm trường/ký túc xá. |
| TC-29 | Đồng bộ lại dữ liệu sang Neo4j khi tác vụ đồng bộ gặp lỗi giữa chừng | Module A & B — Đồng bộ hai kho dữ liệu<br>(`FR-3.1`, `FR-5.2`) | Đảm bảo các bản ghi có trạng thái đồng bộ lỗi (`FAILED`) được tác vụ nền chạy lại bằng câu lệnh `MERGE` giữ nhất quán giữa PostgreSQL và Neo4j mà không tạo nút trùng. |
| TC-30 | Gửi khiếu nại chính chủ và gỡ nhãn cảnh báo trong thời hạn 48 giờ làm việc | Module A — Xử lý khiếu nại<br>(`FR-5.3`, `U012`, `U013`) | • Kiểm tra lưu băm SHA-256 số CCCD và thiết lập hạn xử lý 48 giờ làm việc.<br>• Khi quản trị viên chấp nhận khiếu nại, hệ thống gỡ nhãn danh sách đen và cập nhật lại trạng thái trên Neo4j. |
| TC-31 | Quản lý danh mục ngân hàng, mã BIN và mẫu nhận diện số tài khoản | Module A — Quản trị ngân hàng<br>(`FR-5.4`, `U014`) | Kiểm tra các thao tác thêm, xem, cập nhật và ngừng kích hoạt thông tin ngân hàng, mã BIN Napas và biểu thức nhận diện số tài khoản. |
| TC-32 | Hiệu chỉnh trọng số rủi ro và kiểm tra điều kiện tổng trọng số bằng 1,00 | Module A — Cấu hình tham số<br>(`FR-5.5`, `U015`) | • Cập nhật tham số thành công và lưu nhật ký kiểm toán khi tổng 4 trọng số bằng 1,00.<br>• Từ chối nếu tổng khác 1,00 hoặc ngưỡng phân tầng sai thứ tự. |
| TC-33 | Khóa tài khoản gửi báo cáo rác và lưu nhật ký kiểm toán quản trị | Module A — Quản lý người dùng<br>(`FR-5.6`) | Kiểm tra quản trị viên khóa tạm (`suspended`) hoặc khóa vĩnh viễn (`banned`) tài khoản vi phạm và hệ thống lưu đầy đủ giá trị trước/sau vào nhật ký kiểm toán. |
| TC-34 | Hiển thị đồ thị liên kết thực thể và dải cảnh báo đòn tâm lý trên giao diện Web | Module C — Giao diện Web<br>(`FR-2`, `FR-3.4`, `U004`, `U009`) | • Giao diện Web vẽ đúng cây liên kết $\le 3$ bước bằng Cytoscape.js và hiển thị kịch bản What-If.<br>• Luôn hiển thị dải liệt kê đòn tâm lý phát hiện được độc lập với nhãn màu rủi ro. |

---

<p align="center" id="bang-5"><em>Bảng 5 — Danh sách tổng hợp 34 ca kiểm thử hệ thống SmartGuard.</em></p><a id="32-dac-ta-cac-test-case"></a>

### 3.2. Đặc tả các test case

Dưới đây là đặc tả chi tiết của 10 ca kiểm thử trọng tâm được chọn từ danh sách 34 ca kiểm thử ở mục 3.1, phủ đều các phân hệ nghiệp vụ và yêu cầu phi chức năng cốt lõi. Phần `Actual Output` và `Result` được ghi nhận trực tiếp từ kết quả chạy bộ kiểm thử tự động `python -m pytest backend/tests/ -v` trên mã nguồn backend (`48 passed, 4 warnings in 1.59s`, Python 3.14.7, FastAPI `TestClient`).

<a id="tc-01"></a>

#### 3.2.1. TC-01 — Đăng ký, đăng nhập và phân quyền theo vai trò

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-01: Đăng ký, đăng nhập và phân quyền theo vai trò (`test_auth.py`) |
| Related Use case | U016, FR-0.1 |
| Context | Máy chủ FastAPI đang chạy; người dùng chưa đăng nhập gửi yêu cầu đăng ký, đăng nhập và truy xuất thông tin cá nhân qua `/api/v1/auth/*`. |
| Input Data | 1) Đăng ký: `full_name="Trần Thị B"`, `phone="0987654321"`, `password="SecurePassword123"`, `role="guardian"`.<br>2) Đăng nhập hợp lệ: `phone="0912345678"`, `password="Password123@"`.<br>3) Đăng nhập sai mật khẩu: `password="WrongPassword"`.<br>4) Gọi `/api/v1/auth/me` không có header hoặc token giả. |
| Expected Output | 1) Đăng ký thành công trả mã `201`; đăng ký trùng SĐT bị từ chối với mã `400`.<br>2) Đăng nhập hợp lệ trả mã `200`, có `access_token` và `token_type="bearer"`.<br>3) Sai mật khẩu trả mã `401` (`INVALID_CREDENTIALS`).<br>4) Gọi `/me` thiếu hoặc sai token trả mã `401`. |
| Test steps | 1. Gửi `POST /api/v1/auth/register` tạo tài khoản mới.<br>2. Gửi lại cùng SĐT để kiểm tra chặn trùng.<br>3. Gửi `POST /api/v1/auth/login` với mật khẩu đúng và mật khẩu sai.<br>4. Gửi `GET /api/v1/auth/me` có và không có `Bearer <token>`. |
| Actual Output | `test_login_success`, `test_login_invalid_credentials`, `test_register_and_login_flow`, `test_me_unauthorized` trong `backend/tests/test_auth.py` thực thi đúng mã trạng thái `201`, `400`, `200`, `401` và cấu trúc JWT như kỳ vọng. |
| Result | Passed |

<p align="center" id="bang-6"><em>Bảng 6 — Đặc tả Test case TC-01.</em></p>

<a id="tc-05"></a>

#### 3.2.2. TC-05 — Giám sát cuộc gọi số lạ và kích hoạt cảnh báo đỏ + SOS

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-05: Giám sát cuộc gọi số lạ ngoài danh bạ và bật cảnh báo đỏ + SOS (`test_api.py`, `test_verification.py`) |
| Related Use case | U001, U003, FR-1.1, FR-1.3 |
| Context | Thiết bị nhận cuộc gọi từ số lạ; nhánh xử lý nhanh (Fast-Path) gọi `POST /api/v1/verify/entity` kiểm tra số điện thoại trên đồ thị và tính điểm tín nhiệm. |
| Input Data | `entity_type = "phone_number"`, `entity_value = "0987654321"` — số điện thoại đã có liên kết trực tiếp với báo cáo lừa đảo trong đồ thị mẫu. |
| Expected Output | `success = true`, `risk_level = "CRITICAL"`, `credit_score < 50.0`, `trigger_sos = true`, `graph_depth = 1`, kèm thông điệp cảnh báo không nghe máy và không chuyển khoản. |
| Test steps | 1. Khởi tạo `VerifyEntityRequest(entity_type=PHONE, entity_value="0987654321")`.<br>2. Gọi `VerificationService.verify_single_entity()` và endpoint `POST /api/v1/verify/entity`.<br>3. Kiểm tra `credit_score`, `risk_level`, `trigger_sos` và `graph_depth`. |
| Actual Output | `test_fast_path_verified_scam_phone` và `test_verify_entity_api_fast_path` trả về `risk_level=CRITICAL`, `credit_score < 50.0`, `trigger_sos=True`, `graph_depth=1` đúng như dự kiến; dịch vụ `SmartGuardCallScreeningService` trong `mobile/` tích hợp trực tiếp hợp đồng API này kèm cơ chế dự phòng danh sách đen ngoại tuyến. |
| Result | Passed |

<p align="center" id="bang-7"><em>Bảng 7 — Đặc tả Test case TC-05.</em></p>

<a id="tc-10"></a>

#### 3.2.3. TC-10 — Chuyển phát tín hiệu SOS khẩn cấp tới người bảo hộ

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-10: Liên kết người bảo hộ và kích hoạt SOS kèm cảnh báo khu vực (`test_endpoints_extra.py`) |
| Related Use case | U003, U016, FR-1.4, FR-4.1, FR-4.2 |
| Context | Người dùng đã liên kết tài khoản người bảo hộ; phát sinh sự kiện nguy hiểm có `risk_score = 15.0` tại tọa độ TP.HCM. |
| Input Data | 1) `POST /api/v1/sos/link-guardian`: `user_phone="0912345678"`, `guardian_phone="0988776655"`, `relationship="Con trai"`.<br>2) `POST /api/v1/sos/trigger`: `user_id="0912345678"`, `suspicious_entity="1029384756"`, `risk_score=15.0`, `lat=10.762622`, `lng=106.682333`.<br>3) `GET /api/v1/alerts/nearby?lat=10.762622&lng=106.682333&radius_km=3`. |
| Expected Output | 1) Liên kết bảo hộ trả mã `200`, `guardians_count >= 1`.<br>2) Kích hoạt SOS trả mã `200`, `success = true`.<br>3) Danh sách cảnh báo khu vực trả về ít nhất 1 cảnh báo có `risk_level = "CRITICAL"`. |
| Test steps | 1. Gửi yêu cầu liên kết người bảo hộ.<br>2. Gửi yêu cầu kích hoạt SOS với điểm tín nhiệm dưới 25.<br>3. Truy vấn API cảnh báo lân cận bán kính 3 km để xác nhận sự kiện đã được ghi nhận. |
| Actual Output | `test_sos_and_nearby_alerts_flow` đạt cả 3 bước (`200 OK`, `guardians_count >= 1`, `success=True`, `alerts[0]["risk_level"] == "CRITICAL"`). |
| Result | Passed |

<p align="center" id="bang-8"><em>Bảng 8 — Đặc tả Test case TC-10.</em></p>

<a id="tc-12"></a>

#### 3.2.4. TC-12 — Thẩm định đa phương thức bài đăng trên nhánh phân tích sâu

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-12: Thẩm định bài đăng cho thuê trọ lừa đảo kết hợp văn bản, VietQR và pHash (`test_verification.py`) |
| Related Use case | U004, U005, U006, U007, FR-2.1, FR-2.3 |
| Context | Người dùng dán bài đăng thuê trọ kèm liên kết VietQR và mã băm ảnh lên cổng kiểm chứng nhánh phân tích sâu (Deep-Path). |
| Input Data | `content`: *"Cho thuê phòng trọ cao cấp Q10 full nội thất, giá rẻ bất ngờ chỉ 2tr. Đang có nhiều người hỏi xem phòng, yêu cầu cọc giữ phòng trước 1 triệu vào tài khoản."*<br>`qr_payloads`: `["https://img.vietqr.io/image/970422-1029384756-compact2.png"]`<br>`image_hashes`: `["a1b2c3d4e5f60718"]` |
| Expected Output | Hệ thống hợp nhất điểm phạt từ 4 kênh (NLP cọc phòng trọ, STK `1029384756` trong đồ thị đen, pHash trùng ảnh mẫu), trả về `risk_level = "CRITICAL"`, `trigger_sos = true`, `len(detected_patterns) >= 2` và `len(what_if_scenarios) == 3`. |
| Test steps | 1. Tạo `VerifyPostRequest` với nội dung văn bản, chuỗi VietQR và pHash.<br>2. Gọi `VerificationService.verify_post()`.<br>3. Kiểm tra danh sách dấu hiệu phát hiện, kịch bản What-If, mức rủi ro và cờ SOS. |
| Actual Output | `test_deep_path_rental_scam_post_with_vietqr` trả về `success=True`, `risk_level=CRITICAL`, `trigger_sos=True`, phát hiện đủ mẫu vi phạm và sinh đúng 3 bước kịch bản What-If. |
| Result | Passed |

<p align="center" id="bang-9"><em>Bảng 9 — Đặc tả Test case TC-12.</em></p>

<a id="tc-13"></a>

#### 3.2.5. TC-13 — Giải mã VietQR chuẩn EMVCo Napas247 và tra cứu tài khoản

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-13: Giải mã URL VietQR và chuỗi TLV chuẩn EMVCo (`test_vision.py`, `test_api.py`) |
| Related Use case | U007, FR-2.3, FR-2.6 |
| Context | Người dùng cung cấp đường dẫn ảnh VietQR hoặc chuỗi dữ liệu thô chuẩn EMVCo Napas247 để kiểm tra tài khoản thụ hưởng. |
| Input Data | 1) URL: `"https://img.vietqr.io/image/970422-1029384756-compact2.png"`<br>2) Chuỗi EMVCo thô: `"0002015406100000"` |
| Expected Output | 1) Với URL: `is_valid = true`, `bank_bin = "970422"`, `account_number = "1029384756"`.<br>2) Với chuỗi TLV: `is_valid = true`, `amount = 100000.0`.<br>3) API `POST /api/v1/verify/vietqr` trả mã `200`. |
| Test steps | 1. Gọi `VisionService.parse_vietqr_tlv()` với URL VietQR.<br>2. Gọi `VisionService.parse_vietqr_tlv()` với chuỗi TLV có tag `54` (số tiền).<br>3. Gọi endpoint `POST /api/v1/verify/vietqr` kiểm tra phản hồi JSON. |
| Actual Output | `test_vietqr_url_parsing`, `test_vietqr_emvco_tlv_parsing` và `test_verify_vietqr_api` giải mã chính xác mã BIN `970422`, số tài khoản `1029384756` và số tiền `100000.0`. |
| Result | Passed |

<p align="center" id="bang-10"><em>Bảng 10 — Đặc tả Test case TC-13.</em></p>

<a id="tc-17"></a>

#### 3.2.6. TC-17 — Kiểm tra giá trị biên thuật toán so khớp ảnh bằng pHash

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-17: Tính khoảng cách Hamming pHash 64-bit và tải ảnh multipart (`test_vision.py`, `test_endpoints_extra.py`) |
| Related Use case | U005, FR-2.2, NFR-2 |
| Context | So sánh mã băm tri giác 64-bit (16 ký tự hex) của ảnh tải lên với kho ảnh lừa đảo và kiểm tra từ chối tệp hỏng. |
| Input Data | 1) Cặp giống nhau: `"a1b2c3d4e5f60718"` vs `"a1b2c3d4e5f60718"`.<br>2) Cặp sai 1 bit: `"a1b2c3d4e5f60719"` vs `["a1b2c3d4e5f60718"]`.<br>3) Cặp khác 64 bit: `"ffffffffffffffff"` vs `["0000000000000000"]`.<br>4) Tải ảnh PNG hợp lệ và tệp giả `b"not-an-image"` lên `POST /api/v1/verify/image-phash`. |
| Expected Output | 1) Khoảng cách Hamming lần lượt bằng `0`, `1` (điểm phạt `> 90.0`, khớp hash gốc) và `64` (điểm phạt `0.0`, `matched = None`).<br>2) Ảnh PNG hợp lệ trả mã `200` kèm `calculated_phash` dài 16 ký tự; tệp hỏng bị từ chối với mã `400`. |
| Test steps | 1. Gọi `VisionService.hamming_distance()` và `evaluate_image_similarity()` cho 3 cặp hash.<br>2. Gửi request multipart ảnh PNG hợp lệ và tệp byte lỗi tới `/api/v1/verify/image-phash`. |
| Actual Output | Toàn bộ 6 ca kiểm thử (`test_hamming_distance_identical`, `test_hamming_distance_one_bit`, `test_evaluate_image_similarity_match`, `test_evaluate_image_similarity_safe`, `test_verify_image_phash_multipart_upload`, `test_verify_image_phash_invalid_file_rejected`) đều đạt kết quả chính xác. |
| Result | Passed |

<p align="center" id="bang-11"><em>Bảng 11 — Đặc tả Test case TC-17.</em></p>

<a id="tc-18"></a>

#### 3.2.7. TC-18 — Phân loại đòn tâm lý và sinh kịch bản giả định What-If

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-18: Nhận diện các nhóm kịch bản thao túng tâm lý tiếng Việt và văn bản an toàn (`test_nlp.py`) |
| Related Use case | U004, U006, FR-2.4, FR-2.5 |
| Context | Bộ phân tích `NLPService` kiểm tra các mẫu tin nhắn thuộc 3 kịch bản lừa đảo phổ biến và 1 tin nhắn giao tiếp bình thường. |
| Input Data | 1) Văn bản thông thường không chứa dấu hiệu thúc ép/chuyển tiền.<br>2) Tin nhắn lừa cọc phòng trọ giá rẻ.<br>3) Tin nhắn tuyển cộng tác viên việc nhẹ lương cao, nạp tiền làm nhiệm vụ.<br>4) Tin nhắn mạo danh cơ quan công an/tòa án đe dọa rửa tiền. |
| Expected Output | Tin nhắn thông thường trả điểm phạt bằng `0` và không phát hiện đòn tâm lý; 3 tin nhắn vi phạm trả về điểm phạt `> 0`, nhận diện đúng nhóm kịch bản và sinh chuỗi kịch bản giả định What-If gồm 3 bước. |
| Test steps | 1. Truyền lần lượt 4 mẫu văn bản vào `NLPService.analyze_text_manipulation()`.<br>2. Kiểm tra điểm phạt, danh sách mẫu phát hiện và số bước What-If trả về. |
| Actual Output | `test_safe_normal_text`, `test_rental_deposit_scam_detection`, `test_recruitment_task_scam_detection`, `test_authority_impersonation_detection` trong `backend/tests/test_nlp.py` đạt đúng kết quả kỳ vọng. |
| Result | Passed |

<p align="center" id="bang-12"><em>Bảng 12 — Đặc tả Test case TC-18.</em></p>

<a id="tc-22"></a>

#### 3.2.8. TC-22 — Truy vấn đường đi ngắn nhất trên đồ thị trong 3 bước

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-22: Truy vấn liên kết trực tiếp, gián tiếp và xuất cây đồ thị thực thể (`test_graph.py`, `test_endpoints_extra.py`) |
| Related Use case | U008, U009, FR-3.2, FR-3.4, NFR-1 |
| Context | Truy vấn đường đi từ số điện thoại/số tài khoản tới nút vi phạm trong phạm vi tối đa 3 bước và trả cấu trúc nút/cạnh cho giao diện đồ thị. |
| Input Data | 1) SĐT vi phạm trực tiếp: `"0987654321"`.<br>2) SĐT rác liên kết gián tiếp: `"0909112233"`.<br>3) SĐT sạch: `"0911999888"`.<br>4) API `GET /api/v1/graph/entity-tree` cho STK `"1029384756"` (`max_depth=3`) và SĐT lạ `"0999888777"`. |
| Expected Output | 1) `"0987654321"` trả `penalty = 100.0`, `depth = 1`.<br>2) `"0909112233"` trả `penalty = 80.0`, `depth = 2`.<br>3) `"0911999888"` trả `penalty = 0.0`, `depth = 0`, `reason = None`.<br>4) API cây đồ thị của `"1029384756"` có `>= 3` nút và `>= 2` cạnh; `"0999888777"` có 1 nút với `is_violation = false`. |
| Test steps | 1. Gọi `GraphService.query_entity_risk()` cho 3 số điện thoại.<br>2. Gọi `GET /api/v1/graph/entity-tree` cho 2 thực thể và kiểm tra cấu trúc `nodes`/`edges`. |
| Actual Output | `test_graph_direct_scam_phone`, `test_graph_indirect_burner_sim`, `test_graph_safe_clean_phone`, `test_graph_entity_tree_known_syndicate`, `test_graph_entity_tree_unknown_entity` trả đúng độ sâu, điểm phạt và cấu trúc đồ thị. |
| Result | Passed |

<p align="center" id="bang-13"><em>Bảng 13 — Đặc tả Test case TC-22.</em></p>

<a id="tc-25"></a>

#### 3.2.9. TC-25 — Kiểm tra giá trị biên thang điểm tín nhiệm và phân tầng rủi ro

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-25: Tính điểm tín nhiệm từ 4 thành phần trọng số và ánh xạ 4 mức rủi ro (`test_scoring.py`) |
| Related Use case | U008, FR-3.3, FR-3.5 |
| Context | Kiểm chứng công thức $P = 0.40 \cdot S_g + 0.25 \cdot S_p + 0.20 \cdot S_s + 0.15 \cdot S_i$ và $CS = \max(0, 100 - P)$ tại các ngưỡng phân tầng 80 / 50 / 25. |
| Input Data | 1) An toàn tuyệt đối: `(0, 0, 0, 0)`.<br>2) Thận trọng: `(0, 60, 50, 0)`.<br>3) Nguy cơ cao: `(80, 80, 0, 0)`.<br>4) Cực kỳ nguy hiểm: `(100, 100, 100, 100)`. |
| Expected Output | 1) `(100.0, "SAFE")`<br>2) `(75.0, "CAUTION")`<br>3) `(48.0, "HIGH_RISK")`<br>4) `(0.0, "CRITICAL")` |
| Test steps | 1. Gọi hàm `calculate_credit_score()` lần lượt với 4 bộ đầu vào.<br>2. Đối chiếu giá trị điểm tín nhiệm và nhãn rủi ro trả về. |
| Actual Output | `test_perfect_safe_entity`, `test_caution_threshold`, `test_high_risk_threshold`, `test_critical_scam_ring` trong `backend/tests/test_scoring.py` khớp chính xác 100%. |
| Result | Passed |

<p align="center" id="bang-14"><em>Bảng 14 — Đặc tả Test case TC-25.</em></p>

<a id="tc-26"></a>

#### 3.2.10. TC-26 — Gửi báo cáo tố cáo kèm ảnh biên lai ủy nhiệm chi

| Hạng mục | Nội dung |
|:---|:---|
| Test case | TC-26: Gửi báo cáo tố cáo kèm ảnh minh chứng và truy vấn lại danh sách (`test_endpoints_extra.py`) |
| Related Use case | U010, FR-5.1 |
| Context | Người dùng gửi tố cáo một số tài khoản ngân hàng lừa đảo cọc phòng trọ kèm ảnh biên lai PNG qua form multipart. |
| Input Data | `POST /api/v1/reports/submit`: `entity_type="bank_account"`, `entity_value="1029384756"`, `incident_type="DEPOSIT_SCAM"`, `description="Thuê phòng trọ chuyển cọc xong chặn Zalo"`, `files={"evidence_image": ("receipt.png", png_bytes, "image/png")}`. |
| Expected Output | Trả mã `201`, bản ghi mới có trạng thái chờ duyệt (`PENDING_VERIFICATION`), tính sẵn `evidence_phash` 16 ký tự hex, và xuất hiện trong danh sách trả về của `GET /api/v1/reports`. |
| Test steps | 1. Gửi `POST /api/v1/reports/submit` kèm dữ liệu biểu mẫu và tệp ảnh PNG.<br>2. Kiểm tra mã `201`, trạng thái và độ dài `evidence_phash`.<br>3. Gọi `GET /api/v1/reports` xác nhận `report_id` vừa tạo có trong danh sách. |
| Actual Output | `test_submit_and_list_reports` trả mã `201`, `status == "PENDING_VERIFICATION"`, `len(evidence_phash) == 16` và tìm thấy `report_id` trong `GET /api/v1/reports`. |
| Result | Passed |

<p align="center" id="bang-15"><em>Bảng 15 — Đặc tả Test case TC-26.</em></p>
