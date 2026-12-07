<div align="center">

**ĐẠI HỌC QUỐC GIA THÀNH PHỐ HỒ CHÍ MINH**  
**TRƯỜNG ĐẠI HỌC KHOA HỌC TỰ NHIÊN**  
KHOA CÔNG NGHỆ THÔNG TIN — BỘ MÔN CÔNG NGHỆ PHẦN MỀM  

---

**NHẬP MÔN CÔNG NGHỆ PHẦN MỀM**

# TÀI LIỆU THIẾT KẾ

### HỆ THỐNG KIỂM CHỨNG VÀ CẢNH BÁO LỪA ĐẢO TRỰC TUYẾN

| | |
|---:|:---|
| **Môn học** | Nhập môn Công nghệ Phần mềm |
| **Lớp học phần** | 24_31 |
| **Nhóm thực hiện** | Nhóm 03 |
| **Giảng viên hướng dẫn** | ThS. Ngô Ngọc Đăng Khoa |
| **Thành viên thực hiện** | 24120149 - Đặng Quang Tiến<br>24120334 - Hoàng Khang<br>24120397 - Trương Bảo Nguyên<br>24120425 - Sỉn Thăng Quyền |

*Thành phố Hồ Chí Minh, ngày 05 tháng 12 năm 2026*

</div>

---

## MỤC LỤC

- [Danh mục hình ảnh](#danh-muc-hinh-anh)
- [Danh mục bảng biểu](#danh-muc-bang-bieu)
- [Tài liệu thiết kế](#tai-lieu-thiet-ke)
- [1. Bảng đánh giá thành viên](#1-bang-danh-gia-thanh-vien)
- [2. Mô hình quan niệm](#2-mo-hinh-quan-niem)
- [3. Thiết kế kiến trúc](#3-thiet-ke-kien-truc)
    - [3.1. Mục tiêu và ràng buộc kiến trúc](#31-muc-tieu-va-rang-buoc-kien-truc)
    - [3.2. Cây phân rã hệ thống](#32-cay-phan-ra-he-thong)
    - [3.3. Kiểu kiến trúc và lý do lựa chọn](#33-kieu-kien-truc-va-ly-do-lua-chon)
    - [3.4. Mô tả các thành phần](#34-mo-ta-cac-thanh-phan)
        - [3.4.1. Module D – Ứng dụng Android](#341-module-d-ung-dung-android)
        - [3.4.2. Module C – Ứng dụng web](#342-module-c-ung-dung-web)
        - [3.4.3. Module A – Tài khoản, tố cáo và quản trị](#343-module-a-tai-khoan-to-cao-va-quan-tri)
        - [3.4.4. Module B – Lõi đồ thị và chấm điểm](#344-module-b-loi-do-thi-va-cham-diem)
        - [3.4.5. Dịch vụ ngoài](#345-dich-vu-ngoai)
    - [3.5. Các điểm đặc biệt trong thiết kế](#35-cac-diem-dac-biet-trong-thiet-ke)
        - [3.5.1. Lưu trữ đa mô hình](#351-luu-tru-da-mo-hinh)
        - [3.5.2. Hai nhánh xử lý và đường ống phân tích nội dung](#352-hai-nhanh-xu-ly-va-duong-ong-phan-tich-noi-dung)
        - [3.5.3. Các mẫu thiết kế áp dụng](#353-cac-mau-thiet-ke-ap-dung)
    - [3.6. Triển khai](#36-trien-khai)
    - [3.7. Cấu trúc mã nguồn](#37-cau-truc-ma-nguon)
    - [3.8. Góc nhìn động của các luồng chính](#38-goc-nhin-dong-cua-cac-luong-chinh)
- [4. Thiết kế dữ liệu](#4-thiet-ke-du-lieu)
    - [4.1. Sơ đồ dữ liệu](#41-so-do-du-lieu)
        - [4.1.1. Lược đồ quan hệ trên PostgreSQL](#411-luoc-do-quan-he-tren-postgresql)
        - [4.1.2. Lược đồ đồ thị trên Neo4j](#412-luoc-do-do-thi-tren-neo4j)
    - [4.2. Đặc tả dữ liệu](#42-dac-ta-du-lieu)
        - [4.2.1. Danh sách các bảng](#421-danh-sach-cac-bang)
        - [4.2.2. Đặc tả chi tiết các bảng](#422-dac-ta-chi-tiet-cac-bang)
        - [4.2.3. Cấu trúc dữ liệu JSON](#423-cau-truc-du-lieu-json)
        - [4.2.4. Dữ liệu khởi tạo của bảng tham số](#424-du-lieu-khoi-tao-cua-bang-tham-so)
        - [4.2.5. Đặc tả nút và cạnh trên Neo4j](#425-dac-ta-nut-va-canh-tren-neo4j)
        - [4.2.6. Đối chiếu với mã nguồn và báo cáo phân tích](#426-doi-chieu-voi-ma-nguon-va-bao-cao-phan-tich)
    - [4.3. Dữ liệu cho mô hình AI và dữ liệu mẫu](#43-du-lieu-cho-mo-hinh-ai-va-du-lieu-mau)
- [PHỤ LỤC A. Kế hoạch dữ liệu và huấn luyện bộ phân loại đòn tâm lý](#phu-luc-a)

---

<a id="danh-muc-hinh-anh"></a>

## DANH MỤC HÌNH ẢNH

- [Hình 1 — Mô hình quan niệm EER của hệ thống](#hinh-1)
- [Hình 2 — Cây phân rã hệ thống theo chiều dọc](#hinh-2)
- [Hình 3 — Kiến trúc phân tầng của hệ thống](#hinh-3)
- [Hình 4 — Sơ đồ lớp của phân hệ kiểm chứng và chấm điểm](#hinh-4)
- [Hình 5 — Sơ đồ triển khai theo mô hình khách – chủ](#hinh-5)
- [Hình 6 — Sơ đồ tuần tự luồng kiểm chứng bài đăng trên web](#hinh-6)
- [Hình 7 — Sơ đồ tuần tự luồng kiểm tra cuộc gọi lạ và phát SOS](#hinh-7)
- [Hình 8 — Lược đồ dữ liệu quan hệ trên PostgreSQL](#hinh-8)
- [Hình 9 — Lược đồ đồ thị thực thể trên Neo4j](#hinh-9)

---

<a id="danh-muc-bang-bieu"></a>

## DANH MỤC BẢNG BIỂU

- [Bảng 1 — Bảng đánh giá thành viên và mức độ đóng góp](#bang-1)
- [Bảng 2 — Mô tả các thực thể trong mô hình quan niệm](#bang-2)
- [Bảng 3 — Mẫu kiến trúc khách – chủ trong hệ thống](#bang-3)
- [Bảng 4 — Mẫu kiến trúc phân tầng trong hệ thống](#bang-4)
- [Bảng 5 — Các thành phần chính của hệ thống](#bang-5)
- [Bảng 6 — Các kết nối giữa các thành phần](#bang-6)
- [Bảng 7 — Kết nối của Module A với các thành phần khác](#bang-7)
- [Bảng 8 — Mô tả các lớp chính của Module B](#bang-8)
- [Bảng 9 — Dịch vụ ngoài và cách xử lý khi lỗi](#bang-9)
- [Bảng 10 — Mẫu kho dữ liệu trong hệ thống](#bang-10)
- [Bảng 11 — Mẫu đường ống và bộ lọc trong hệ thống](#bang-11)
- [Bảng 12 — Các mẫu thiết kế áp dụng trong hệ thống](#bang-12)
- [Bảng 13 — Bảng dữ liệu theo module sở hữu](#bang-13)
- [Bảng 14 — Danh sách các bảng dữ liệu trên PostgreSQL](#bang-14)
- [Bảng 15 — Đặc tả bảng users](#bang-15)
- [Bảng 16 — Đặc tả bảng user_devices](#bang-16)
- [Bảng 17 — Đặc tả bảng family_guardians](#bang-17)
- [Bảng 18 — Đặc tả bảng sos_alerts](#bang-18)
- [Bảng 19 — Đặc tả bảng sos_alert_recipients](#bang-19)
- [Bảng 20 — Đặc tả bảng banks](#bang-20)
- [Bảng 21 — Đặc tả bảng bank_accounts](#bang-21)
- [Bảng 22 — Đặc tả bảng phone_numbers](#bang-22)
- [Bảng 23 — Đặc tả bảng social_profiles](#bang-23)
- [Bảng 24 — Đặc tả bảng malicious_domains](#bang-24)
- [Bảng 25 — Đặc tả bảng incident_categories](#bang-25)
- [Bảng 26 — Đặc tả bảng scam_reports](#bang-26)
- [Bảng 27 — Đặc tả bảng evidence_attachments](#bang-27)
- [Bảng 28 — Đặc tả bảng image_hashes](#bang-28)
- [Bảng 29 — Đặc tả bảng lookup_history](#bang-29)
- [Bảng 30 — Đặc tả bảng area_alerts](#bang-30)
- [Bảng 31 — Đặc tả bảng disputes](#bang-31)
- [Bảng 32 — Đặc tả bảng audit_logs](#bang-32)
- [Bảng 33 — Đặc tả bảng system_configs](#bang-33)
- [Bảng 34 — Giá trị khởi tạo của bảng system_configs](#bang-34)
- [Bảng 35 — Đặc tả các nhãn nút trên Neo4j](#bang-35)
- [Bảng 36 — Đặc tả các kiểu cạnh trên Neo4j](#bang-36)
- [Bảng 37 — Các điểm hiệu chỉnh so với mã nguồn hiện tại](#bang-37)
- [Bảng 38 — Ánh xạ nhãn nút và kiểu cạnh Neo4j so với báo cáo phân tích](#bang-38)
- [Bảng 39 — Nhãn đòn tâm lý của bộ phân loại NLPService](#bang-39)
- [Bảng 40 — Quy mô dữ liệu mẫu trên Neo4j](#bang-40)
- [Bảng 41 — Kế hoạch dữ liệu, huấn luyện và đánh giá bộ phân loại đòn tâm lý](#bang-41)

---

<a id="tai-lieu-thiet-ke"></a>

## TÀI LIỆU THIẾT KẾ

Tài liệu này trình bày kết quả giai đoạn thiết kế của hệ thống kiểm chứng và cảnh báo lừa đảo trực tuyến bằng đồ thị liên kết thực thể, được xây dựng trực tiếp từ các yêu cầu chức năng FR-0 đến FR-5, các yêu cầu phi chức năng NFR-1 đến NFR-8 và mười sáu ca sử dụng U001 đến U016 đã chốt trong báo cáo phân tích yêu cầu. Nội dung gồm bốn phần chính:

- Mô hình quan niệm: xác định các thực thể ngữ nghĩa của bài toán và mối quan hệ giữa chúng, độc lập với công nghệ lưu trữ.
- Thiết kế kiến trúc: phân rã hệ thống thành các thành phần, mô tả cách tổ chức phân tầng, mô hình triển khai và các mẫu thiết kế được áp dụng.
- Thiết kế dữ liệu: chuyển mô hình quan niệm thành lược đồ quan hệ trên PostgreSQL và lược đồ đồ thị trên Neo4j, kèm đặc tả chi tiết từng thuộc tính, kế hoạch dữ liệu cho mô hình AI và sơ đồ tuần tự các luồng chính.
- Thiết kế giao diện người dùng: các màn hình chính đã được trình bày ở dạng bản mẫu trong mục 5 của báo cáo phân tích yêu cầu; tài liệu này không lặp lại nội dung đó.

---

<a id="1-bang-danh-gia-thanh-vien"></a>

## 1. BẢNG ĐÁNH GIÁ THÀNH VIÊN

Bảng dưới đây tổng hợp danh sách thành viên nhóm cùng tỷ lệ đóng góp tự đánh giá trong quá trình thực hiện giai đoạn thiết kế hệ thống.

| MSSV | Họ và Tên | Đóng góp | Chữ ký |
|:---:|:---|:---:|:---:|
| 24120149 | Đặng Quang Tiến | 100% | |
| 24120334 | Hoàng Khang | 100% | |
| 24120397 | Trương Bảo Nguyên | 100% | |
| 24120425 | Sỉn Thăng Quyền | 100% | |

<p align="center" id="bang-1"><em>Bảng 1 — Bảng đánh giá thành viên và mức độ đóng góp.</em></p>

---

<a id="2-mo-hinh-quan-niem"></a>

## 2. MÔ HÌNH QUAN NIỆM

Mục tiêu của mô hình quan niệm là mô tả các đối tượng mà hệ thống cần ghi nhận và các mối quan hệ nghiệp vụ giữa chúng, trước khi quyết định đối tượng nào lưu ở cơ sở dữ liệu quan hệ và đối tượng nào lưu ở cơ sở dữ liệu đồ thị. Nhóm biểu diễn mô hình bằng ký pháp thực thể kết hợp mở rộng, trong đó lực lượng của mỗi mối kết hợp được thể hiện bằng ký hiệu chân chim và thuộc tính khóa được gạch dưới.

![Mô hình quan niệm EER của hệ thống](img/eer.png)

<p align="center" id="hinh-1"><em>Hình 1 — Mô hình quan niệm EER của hệ thống.</em></p>

Thành phần trung tâm của mô hình là thực thể Thực thể định danh, đại diện cho các dấu vết mà đối tượng lừa đảo để lại trên không gian mạng. Xuất phát từ quan sát trong báo cáo phân tích rằng kẻ gian liên tục thay đổi định danh bề mặt nhưng tái sử dụng các mắt xích cốt lõi, nhóm tổng quát hóa bốn loại định danh thành một siêu lớp chung mang nhãn rủi ro, số lần bị báo cáo và trạng thái danh sách đen, rồi chuyên biệt hóa rời nhau thành Số điện thoại, Tài khoản ngân hàng, Tài khoản mạng xã hội và Tên miền. Nhờ vậy, các mối kết hợp *tố cáo*, *đánh giá* và *liên kết* chỉ cần định nghĩa một lần cho siêu lớp; riêng mối kết hợp đệ quy *liên kết* là cơ sở để truy vấn chuỗi quan hệ trong phạm vi ba bước theo FR-3.

Bên cạnh đó, Mã băm ảnh không được xếp vào siêu lớp định danh mà gắn trực tiếp với báo cáo tố cáo. Lý do là một ảnh chỉ trở thành bằng chứng vi phạm khi nằm trong báo cáo đã được duyệt, còn ảnh người dùng tải lên để kiểm chứng chỉ được đem so khớp chứ không lưu lại. Lượt kiểm chứng ghi lại kênh phát sinh, điểm tín nhiệm, bốn điểm phạt thành phần và kịch bản What-If tại thời điểm kiểm chứng; một lượt xuất phát từ ô văn bản tự do có thể không trỏ tới thực thể định danh nào, do đó lực lượng phía Thực thể định danh là không hoặc một.

Ở nhánh cộng đồng, Báo cáo tố cáo nêu đích danh đúng một thực thể định danh, thuộc một Loại vụ việc và bắt buộc đính kèm ít nhất một Minh chứng, phản ánh ràng buộc biên lai bắt buộc của FR-5.1. Khiếu nại được gửi đối với một báo cáo cụ thể, kèm ảnh căn cước công dân để xác minh chính chủ và hạn xử lý 48 giờ làm việc theo FR-5.3. Ngược lại với hai thực thể này, Cảnh báo SOS và Cảnh báo khu vực là các sự kiện do hệ thống sinh ra: cảnh báo SOS do người được bảo hộ phát và được chuyển đến các người bảo hộ, còn cảnh báo khu vực phát sinh từ báo cáo đã được duyệt. Cần lưu ý rằng người bảo hộ không phải một vai trò riêng mà là mối kết hợp đệ quy *bảo hộ* giữa hai người dùng, đúng với quyết định chỉ có hai vai trò người dùng và quản trị viên của FR-0.1; mỗi người dùng có thể sở hữu nhiều Thiết bị để nhận thông báo đẩy.

| Thực thể | Ý nghĩa | Yêu cầu liên quan |
|:---|:---|:---:|
| Người dùng | Tài khoản sử dụng hệ thống với vai trò người dùng hoặc quản trị viên | FR-0 |
| Thiết bị | Điện thoại hoặc trình duyệt đăng nhập, mang mã nhận thông báo FCM | FR-1.4, FR-4 |
| Thực thể định danh | Siêu lớp của mọi định danh có thể bị gắn nhãn rủi ro | FR-2, FR-3 |
| Số điện thoại, Tài khoản ngân hàng, Tài khoản mạng xã hội, Tên miền | Các lớp con chuyên biệt của thực thể định danh | FR-1, FR-2 |
| Ngân hàng | Danh mục ngân hàng tra theo mã BIN của Napas | FR-2.3, FR-5.4 |
| Lượt kiểm chứng | Một lần chấm điểm trên web hoặc Android | FR-1, FR-2, FR-2.8 |
| Loại vụ việc | Phân loại thủ đoạn kèm điểm phạt gốc | FR-3.3, FR-5.5 |
| Báo cáo tố cáo, Minh chứng | Tố giác cộng đồng kèm chứng từ | FR-5.1, FR-5.2 |
| Mã băm ảnh | Dấu vân tay pHash của ảnh trong báo cáo đã duyệt | FR-2.2 |
| Khiếu nại | Yêu cầu gỡ nhãn của chủ tài khoản bị tố cáo | FR-5.3 |
| Cảnh báo SOS | Tín hiệu khẩn cấp gửi người bảo hộ | FR-1.4, FR-4.2 |
| Cảnh báo khu vực | Thông báo phát sóng theo bán kính hoặc phân nhóm | FR-4.1 |

<p align="center" id="bang-2"><em>Bảng 2 — Mô tả các thực thể trong mô hình quan niệm.</em></p>

---

<a id="3-thiet-ke-kien-truc"></a>

## 3. THIẾT KẾ KIẾN TRÚC

Mục này trình bày cách nhóm phân rã hệ thống thành các thành phần có trách nhiệm rõ ràng và cách các thành phần đó phối hợp với nhau. Các quyết định kiến trúc được rút ra trực tiếp từ yêu cầu phi chức năng NFR-1 đến NFR-8 của báo cáo phân tích, cùng với cách chia bốn module A, B, C, D mà nhóm đã thống nhất từ đề xuất đồ án và đang dùng để phân công trong kho mã nguồn.

<a id="31-muc-tieu-va-rang-buoc-kien-truc"></a>

### 3.1. Mục tiêu và ràng buộc kiến trúc

Mỗi mục tiêu dưới đây gắn với một yêu cầu phi chức năng cụ thể và chỉ rõ quyết định thiết kế đáp ứng yêu cầu đó, để có thể kiểm chứng lại khi kiểm thử.

**Mục tiêu**

- Cảnh báo kịp thời (NFR-1): cuộc gọi đến đi qua nhánh xử lý nhanh, chỉ tra bảng `phone_numbers` và đồ thị, không chạy mô hình học máy; tín hiệu SOS được chuyển qua FCM với mức ưu tiên cao để đạt độ trễ dưới một giây.
- Truy vấn đồ thị dưới 500 ms (NFR-1): truy vấn đa bước chạy trên Neo4j thay vì phép nối lồng nhau trên PostgreSQL; mỗi nhãn nút định danh có chỉ mục duy nhất trên thuộc tính `value`.
- Độ chính xác nhận diện (NFR-2): giải mã VietQR theo đúng chuẩn EMVCo; ngưỡng pHash và trọng số đọc từ bảng `system_configs` để hiệu chỉnh mà không sửa mã.
- Quyền riêng tư (NFR-3): ứng dụng Android chỉ gửi lên máy chủ chuỗi khớp mẫu số tài khoản, số điện thoại hoặc đường dẫn, không gửi nội dung tin nhắn; mọi giao tiếp qua HTTPS; khóa của dịch vụ ngoài chỉ nằm ở máy chủ.
- Chịu lỗi dịch vụ ngoài (NFR-6): mọi dịch vụ ngoài được gọi qua lớp điều hợp có thời gian chờ và phương án dự phòng; khi Gemini lỗi, bộ sinh What-If chuyển sang mẫu quy tắc; khi Safe Browsing lỗi, hệ thống vẫn đối chiếu danh sách tên miền cục bộ.
- Giải trình được kết quả (NFR-7): mỗi lượt kiểm chứng lưu đủ bốn điểm phạt thành phần, đường đi trên đồ thị và đòn tâm lý nhận diện vào `lookup_history.penalty_breakdown`.
- Dễ chia việc và mở rộng (NFR-8): máy chủ chia theo module nghiệp vụ, mỗi module sở hữu một nhóm bảng; thêm loại định danh mới chỉ cần thêm một nhãn nút và một bảng định danh.

**Ràng buộc**

- Hai loại khách là ứng dụng web và ứng dụng Android 8.0 trở lên; Android bắt buộc viết native bằng Kotlin vì `CallScreeningService` và `NotificationListenerService` không dùng được qua nền tảng lai.
- Phần xử lý trí tuệ nhân tạo viết bằng Python, nên máy chủ nghiệp vụ dùng FastAPI thay vì Node.js.
- Khi phát triển, toàn bộ máy chủ và hai cơ sở dữ liệu chạy cục bộ bằng Docker Compose; khi triển khai dùng Vercel, nền tảng container, Supabase và Neo4j Aura.
- Nhóm bốn người, mỗi người phụ trách một module; mã nguồn quản lý trong một kho GitHub duy nhất, tích hợp liên tục bằng GitHub Actions.

<a id="32-cay-phan-ra-he-thong"></a>

### 3.2. Cây phân rã hệ thống

Hệ thống được phân rã theo chiều dọc thành bốn khối lớn, mỗi khối tiếp tục chia thành các mô-đun gắn trực tiếp với nhóm yêu cầu chức năng tương ứng. Ký hiệu [A], [B] trên các mô-đun của máy chủ cho biết module phụ trách, nhờ đó toàn bộ yêu cầu FR-0 đến FR-5 đều có đúng một thành viên chịu trách nhiệm.

![Cây phân rã hệ thống](img/decomposition.png)

<p align="center" id="hinh-2"><em>Hình 2 — Cây phân rã hệ thống theo chiều dọc.</em></p>

<a id="33-kieu-kien-truc-va-ly-do-lua-chon"></a>

### 3.3. Kiểu kiến trúc và lý do lựa chọn

Hệ thống được xây dựng theo kiến trúc nhiều tầng, kết hợp mô hình khách – chủ ở mức triển khai và kiến trúc phân tầng ở mức tổ chức mã nguồn của máy chủ. Tầng trình bày gồm ứng dụng Android và ứng dụng web; tầng nghiệp vụ là máy chủ FastAPI; tầng dữ liệu gồm PostgreSQL và Neo4j. Bên trong máy chủ, mỗi module tiếp tục chia thành lớp tiếp nhận yêu cầu, lớp dịch vụ nghiệp vụ và lớp truy cập dữ liệu.

![Kiến trúc phân tầng của hệ thống](img/layers.png)

<p align="center" id="hinh-3"><em>Hình 3 — Kiến trúc phân tầng của hệ thống.</em></p>

**Vì sao chọn kiến trúc này**

- Hai ứng dụng khách khác nền tảng nhưng phải cho cùng một kết quả chấm điểm; đặt toàn bộ nghiệp vụ và mô hình AI ở một máy chủ giúp chỉ cài đặt một lần và kiểm thử một lần.
- Lớp tiếp nhận, lớp dịch vụ và lớp truy cập dữ liệu tách biệt cho phép thay Neo4j cục bộ bằng Neo4j Aura, hoặc thay Gemini bằng mẫu dự phòng, mà không sửa logic nghiệp vụ.
- Quy mô phù hợp với nhóm bốn người trong một học kỳ và với tải dự kiến của bản demo.

**Các phương án không chọn**

- Không xử lý AI trên thiết bị Android, vì mô hình Transformer phân loại đòn tâm lý và kho mã băm ảnh quá nặng cho máy cấu hình thấp của người cao tuổi, đồng thời khó cập nhật nhãn rủi ro kịp thời.
- Không chọn microservices, vì tách kiểm chứng, đồ thị và cảnh báo thành các dịch vụ riêng sẽ phát sinh gọi mạng giữa dịch vụ trên nhánh nhanh, làm khó đạt ngưỡng một giây, đồng thời vượt khả năng vận hành của nhóm.
- Không dùng một cơ sở dữ liệu duy nhất, vì truy vấn liên kết ba bước trên PostgreSQL cần nhiều phép nối lồng nhau, khó đạt 500 ms; ngược lại, lưu tài khoản và nhật ký trên Neo4j sẽ mất ràng buộc toàn vẹn và giao dịch.

| Tên | Khách – chủ (Client–Server) |
|:---|:---|
| **Mô tả** | Chức năng hệ thống được tổ chức thành các dịch vụ trên máy chủ FastAPI; ứng dụng web và ứng dụng Android là khách, truy cập dịch vụ qua REST API. |
| **Sử dụng khi nào** | Khi cùng một tập dữ liệu và logic nghiệp vụ phải phục vụ nhiều loại giao diện khác nhau và nhiều người dùng đồng thời. |
| **Ưu điểm** | Logic chấm điểm và mô hình AI chỉ cài đặt một lần; khách web và Android luôn nhận cùng kết quả; khóa dịch vụ bên ngoài được giữ kín ở máy chủ. |
| **Nhược điểm** | Máy chủ là điểm lỗi đơn; khi máy chủ không phản hồi, chức năng kiểm chứng trên cả hai khách đều gián đoạn. Nhóm giảm thiểu bằng cách để ứng dụng Android vẫn hiển thị cảnh báo mặc định cho số lạ khi hết thời gian chờ. |

<p align="center" id="bang-3"><em>Bảng 3 — Mẫu kiến trúc khách – chủ trong hệ thống.</em></p>

| Tên | Kiến trúc phân tầng (Layered Architecture) |
|:---|:---|
| **Mô tả** | Máy chủ chia thành tầng giao tiếp và xác thực, tầng nghiệp vụ lõi và tầng truy cập dữ liệu; mỗi tầng cung cấp dịch vụ cho tầng bên trên và chỉ phụ thuộc tầng bên dưới. |
| **Sử dụng khi nào** | Khi các thành viên phát triển song song từng phần và cần thay đổi công nghệ ở một tầng mà không ảnh hưởng tầng khác. |
| **Ưu điểm** | Có thể thay Neo4j Aura bằng Neo4j cục bộ khi demo, hoặc thay Gemini bằng mẫu dự phòng, chỉ bằng cách đổi tầng dưới cùng; kiểm tra quyền tập trung ở một tầng nên không bị bỏ sót. |
| **Nhược điểm** | Mỗi yêu cầu phải đi qua nhiều tầng nên tăng chi phí xử lý; nhóm cần đo lại thời gian phản hồi so với ngưỡng 500 ms của truy vấn đồ thị trong NFR. |

<p align="center" id="bang-4"><em>Bảng 4 — Mẫu kiến trúc phân tầng trong hệ thống.</em></p>

**Các thành phần**

| Thành phần | Tầng | Trách nhiệm chính | Công nghệ | Mục |
|:---|:---|:---|:---|:---:|
| Module D – Ứng dụng Android | Trình bày | Giám sát cuộc gọi lạ và thông báo, phát và nhận SOS, tra cứu nhanh | Kotlin, Jetpack Compose, Retrofit, FCM, ML Kit | 3.4.1 |
| Module C – Ứng dụng web | Trình bày | Cổng kiểm chứng, trực quan hóa đồ thị, bản đồ cảnh báo khu vực, trang quản trị | TypeScript, Next.js 14, React 18, Tailwind CSS, Cytoscape.js | 3.4.2 |
| Module A – Tài khoản, tố cáo và quản trị | Nghiệp vụ | Xác thực, bảo hộ, chuyển phát SOS, phát sóng cảnh báo khu vực, tố cáo, khiếu nại, kiểm duyệt, cấu hình | Python 3.11, FastAPI, SQLAlchemy, firebase-admin | 3.4.3 |
| Module B – Lõi đồ thị và chấm điểm | Nghiệp vụ | Điều phối kiểm chứng, giải mã VietQR và mã QR, kiểm tra đường dẫn, so khớp pHash, truy vấn đồ thị, phân tích kịch bản, sinh What-If, tính điểm | Python 3.11, FastAPI, neo4j driver, PhoBERT-base-v2 / ViSoBERT, scikit-learn, imagehash, pyzbar | 3.4.4 |
| Cơ sở dữ liệu | Dữ liệu | Lưu trữ bền vững, ràng buộc toàn vẹn, truy vấn đa bước | PostgreSQL 16, Neo4j 5 | 4 |
| Dịch vụ ngoài | Bên ngoài | Thông báo đẩy, kiểm tra đường dẫn, sinh kịch bản | FCM, Google Safe Browsing, Gemini 2.5 Flash | 3.4.5 |

<p align="center" id="bang-5"><em>Bảng 5 — Các thành phần chính của hệ thống.</em></p>

**Các kết nối**

| Từ → Đến | Giao thức | Nội dung |
|:---|:---|:---|
| Trình duyệt → Vercel | HTTPS | Tải ứng dụng Next.js |
| Ứng dụng web, Android → máy chủ | HTTPS, REST/JSON tại `/api/v1`, JWT trong header `Authorization` | Mọi yêu cầu kiểm chứng, tố cáo, khiếu nại, quản trị |
| Module A ↔ Module B | Gọi hàm trong cùng tiến trình | A gọi B để chấm điểm và để cập nhật bảng định danh, nút đồ thị khi duyệt báo cáo; B chỉ đọc bảng tham số và báo cáo của A |
| Máy chủ → PostgreSQL | TCP, SQLAlchemy | Đọc, ghi bảng; giao dịch khi duyệt báo cáo và gửi SOS |
| Máy chủ → Neo4j | Bolt, Cypher | Truy vấn đường đi; nạp nút khi báo cáo được duyệt |
| Máy chủ → FCM → Android | HTTP v1, khóa dịch vụ ở máy chủ | Đẩy SOS và cảnh báo khu vực |
| Máy chủ → Safe Browsing, Gemini | HTTPS, REST/JSON, khóa API ở máy chủ | Kiểm tra đường dẫn; sinh kịch bản What-If |

<p align="center" id="bang-6"><em>Bảng 6 — Các kết nối giữa các thành phần.</em></p>

<a id="34-mo-ta-cac-thanh-phan"></a>

### 3.4. Mô tả các thành phần

Mỗi thành phần dưới đây được mô tả theo ba nội dung: trách nhiệm gắn với yêu cầu chức năng và ca sử dụng, kết nối với các thành phần khác, và công nghệ cài đặt. Riêng Module B là lõi của hệ thống nên được trình bày thêm sơ đồ lớp.

<a id="341-module-d-ung-dung-android"></a>

#### 3.4.1. Module D – Ứng dụng Android

Ứng dụng Android là lớp bảo vệ chủ động trên thiết bị của người dùng, đặc biệt là người cao tuổi. Ứng dụng chạy nền để giám sát cuộc gọi và thông báo, đồng thời là nơi phát và nhận tín hiệu SOS.

- Đối soát số điện thoại cuộc gọi đến ngoài danh bạ qua `CallScreeningService` và hiển thị biểu ngữ cảnh báo trước khi chuông reo (FR-1.1, U001).
- Đọc thông báo từ Zalo, Messenger, SMS, Email qua `NotificationListenerService`, chỉ tách chuỗi khớp mẫu số tài khoản, số điện thoại, đường dẫn (FR-1.2, U002).
- Phát âm thanh cảnh báo, hiển thị cảnh báo đè màn hình và gửi yêu cầu SOS lên máy chủ khi rủi ro cao hoặc khi người dùng bấm nút (FR-1.3, FR-1.4, U003).
- Nhận thông báo SOS và cảnh báo khu vực qua FCM; tra cứu nhanh và quét mã QR bằng camera (FR-2.1, U007).
- Công nghệ: Kotlin, Android 8.0 trở lên, kiến trúc MVVM, Jetpack Compose, Retrofit, Firebase Messaging, ML Kit Barcode Scanning.

<a id="342-module-c-ung-dung-web"></a>

#### 3.4.2. Module C – Ứng dụng web

Ứng dụng web phục vụ cả người dùng và quản trị viên; menu và trang hiển thị thay đổi theo vai trò trong JWT.

- Cổng kiểm chứng bài đăng, đường dẫn, mã QR và lịch sử kiểm chứng; luôn hiển thị dải cảnh báo liệt kê các đòn tâm lý phát hiện được, độc lập với nhãn màu rủi ro (FR-2, U004, U007).
- Trực quan hóa đồ thị liên kết và cây giải trình điểm phạt bằng Cytoscape.js (FR-3.4, U008, U009).
- Bản đồ cảnh báo khu vực trong bán kính 3 km (FR-4.1, U011).
- Biểu mẫu tố cáo, khiếu nại và trang quản trị cho kiểm duyệt, danh mục ngân hàng, tham số, tài khoản (FR-5, U010, U012–U015).
- Công nghệ: TypeScript, Next.js 14, React 18, Tailwind CSS, Cytoscape.js, axios; triển khai trên Vercel.

<a id="343-module-a-tai-khoan-to-cao-va-quan-tri"></a>

#### 3.4.3. Module A – Tài khoản, tố cáo và quản trị

Module A sở hữu phần dữ liệu nghiệp vụ của hệ thống trên PostgreSQL và các luồng có sự tham gia của quản trị viên.

- Đăng ký, đăng nhập, phân quyền hai vai trò, liên kết người bảo hộ (FR-0, U016).
- Chuyển phát SOS tới người bảo hộ qua FCM và ghi trạng thái từng người nhận, do lớp `SOSService` đảm nhận qua endpoint `/sos/trigger` (FR-4.2, U003).
- Phát sóng cảnh báo khu vực từ báo cáo đã được duyệt và ghi bảng `area_alerts` (FR-4.1); khi duyệt báo cáo, gọi Module B để tính pHash cho ảnh vi phạm rồi ghi vào `image_hashes`.
- Tiếp nhận tố cáo kèm biên lai, kiểm duyệt và nạp thực thể vào đồ thị, xử lý khiếu nại trong 48 giờ, quản lý ngân hàng, tham số và tài khoản (FR-5, U010, U012–U015).
- Công nghệ: Python 3.11, FastAPI, Pydantic v2, SQLAlchemy, python-jose cho JWT, passlib với bcrypt, firebase-admin.

| Thành phần | Chiều | Cách giao tiếp | Nội dung |
|:---|:---|:---|:---|
| Ứng dụng web, Android | Khách gọi A | REST `/auth`, `/sos`, `/reports`, `/disputes`, `/admin` | Tài khoản, SOS, phát sóng cảnh báo khu vực, tố cáo, khiếu nại, quản trị |
| Module B | A gọi B | Gọi hàm trong cùng tiến trình | Chấm điểm thực thể khi cần; yêu cầu tính pHash và nạp nút khi báo cáo được duyệt |
| PostgreSQL | A ghi | SQLAlchemy | Mười bốn bảng do A sở hữu, liệt kê ở mục 4.1.1 |
| FCM | A gọi | HTTP v1 qua firebase-admin | Đẩy SOS tới thiết bị của người bảo hộ và cảnh báo khu vực tới người dùng trong bán kính |

<p align="center" id="bang-7"><em>Bảng 7 — Kết nối của Module A với các thành phần khác.</em></p>

<a id="344-module-b-loi-do-thi-va-cham-diem"></a>

#### 3.4.4. Module B – Lõi đồ thị và chấm điểm

Module B là lõi tính toán của hệ thống: nhận một định danh hoặc một bài đăng, phối hợp các bộ phân tích, truy vấn đồ thị và trả về điểm tín nhiệm kèm giải trình. Module này phục vụ cả nhánh nhanh cho Android và nhánh phân tích sâu cho web.

- Điều phối một lượt kiểm chứng và trả về kết quả thống nhất cho mọi kênh (FR-2, U004).
- Giải mã chuỗi VietQR, giải mã mã QR từ ảnh, kiểm tra đường dẫn, tính và so khớp pHash, lưu lịch sử kiểm chứng (FR-2.2, FR-2.3, FR-2.6–FR-2.8, U005, U007).
- Nhận diện đòn tâm lý và sinh kịch bản What-If tối thiểu ba bước (FR-2.4, FR-2.5, U006).
- Nạp thực thể, truy vấn đường đi trong phạm vi ba bước, tính điểm theo công thức đã chốt và gán mức rủi ro (FR-3, U008, U009).
- Công nghệ: Python 3.11, FastAPI, neo4j driver, PhoBERT-base-v2 / ViSoBERT, scikit-learn, imagehash, pyzbar, Gemini 2.5 Flash qua lớp điều hợp.

Sơ đồ lớp dưới đây vẽ theo quy ước: mỗi lớp ứng với một tệp hoặc một lớp Python trong thư mục `backend/app`, gắn khuôn mẫu theo vai trò trong kiến trúc phân tầng; mũi tên nét đứt thể hiện chiều gọi từ lớp tiếp nhận xuống lớp dịch vụ và lớp truy cập dữ liệu; các lớp `TacticClassifier`, `TransformerTacticClassifier`, `LinearTacticClassifier`, `WhatIfGenerator`, `ConfigRepository`, `LookupRepository` là phần thiết kế bổ sung chưa có trong mã nguồn hiện tại.

![Sơ đồ lớp Module B](img/class_verify.png)

<p align="center" id="hinh-4"><em>Hình 4 — Sơ đồ lớp của phân hệ kiểm chứng và chấm điểm.</em></p>

| Lớp | Loại | Tệp | Trách nhiệm |
|:---|:---|:---|:---|
| `VerificationRouter` | «controller» | `api/v1/endpoints/verification.py` | Nhận các yêu cầu kiểm chứng (`/verify/entity`, `/verify/vietqr`, `/verify/image-phash`, `/verify/post`), kiểm tra dữ liệu vào bằng Pydantic, gọi `VerificationService` |
| `VerificationService` | «service» | `services/verification_service.py` | Façade điều phối: nhánh nhanh `verify_single_entity()`, nhánh sâu `verify_post()` |
| `ScoringService` | «service» | `services/scoring_service.py` | Tính tổng điểm phạt, điểm tín nhiệm, mức rủi ro và cờ kích hoạt SOS theo ba bước: (1) tính điểm tín nhiệm CS theo công thức báo cáo phân tích và ánh xạ nhãn theo ngưỡng 80/50/25; (2) áp sàn nhãn theo số đòn tâm lý (từ 1 đòn tối thiểu CAUTION, từ 2 đòn tối thiểu HIGH_RISK, không đẩy lên CRITICAL và không bật SOS); (3) áp quy tắc ghi đè: định danh nối tới báo cáo vi phạm trong phạm vi `graph_max_hops` bước thì đặt mức rủi ro là CRITICAL, bất kể điểm tín nhiệm. Cờ SOS bật khi CS < 25 hoặc khi áp dụng bước (3), đúng điều kiện của U003 |
| `NLPService` | «service» | `services/nlp_service.py` | Nhận diện đòn tâm lý trong văn bản, dùng `TacticClassifier`: mô hình Transformer chính, chuyển sang mô hình tuyến tính khi lỗi hoặc quá thời gian; trả tập đòn tâm lý và S_s |
| `TacticClassifier` | «interface» | Thiết kế bổ sung | Giao diện chung cho các bộ phân loại đòn tâm lý đa nhãn |
| `TransformerTacticClassifier` | «strategy» | Thiết kế bổ sung | Bộ phân loại chính dùng mô hình Transformer tốt nhất đạt ngưỡng nghiệm thu (PhoBERT-base-v2 hoặc ViSoBERT) |
| `LinearTacticClassifier` | «strategy» | Thiết kế bổ sung | Bộ phân loại đối chứng và dự phòng dùng TF-IDF kết hợp Calibrated LinearSVC khi mô hình chính lỗi hoặc quá thời gian |
| `VisionService` | «service» | `services/vision_service.py` | Giải mã VietQR, đánh giá bất thường thông tin thanh toán để tính điểm phạt S_p, tính khoảng cách Hamming và điểm phạt trùng ảnh S_i |
| `GraphService` | «repository» | `services/graph_service.py` | Chạy truy vấn Cypher, quy đổi độ sâu đường đi thành điểm phạt S_g |
| `WhatIfGenerator` | «interface» | Thiết kế bổ sung | Giao diện chung cho hai chiến lược sinh kịch bản Gemini và mẫu quy tắc |
| `VerificationResult`, `PenaltyBreakdown` | «schema» | `schemas/verification.py` | Hợp đồng dữ liệu trả về cho web và Android |

<p align="center" id="bang-8"><em>Bảng 8 — Mô tả các lớp chính của Module B.</em></p>

<a id="345-dich-vu-ngoai"></a>

#### 3.4.5. Dịch vụ ngoài

Cả ba dịch vụ ngoài chỉ được gọi từ máy chủ, khóa truy cập đặt trong biến môi trường, và chức năng chính vẫn chạy khi dịch vụ lỗi.

| Dịch vụ | Dùng cho | Module gọi | Khi dịch vụ lỗi |
|:---|:---|:---:|:---|
| Firebase Cloud Messaging | Đẩy SOS và cảnh báo khu vực (FR-4) | A | Ghi `delivery_status = FAILED`, thử lại; ứng dụng Android vẫn hiển thị cảnh báo cục bộ |
| Google Safe Browsing | Kiểm tra đường dẫn (FR-2.7) | B | Chỉ đối chiếu bảng `malicious_domains`, ghi chú kết quả chưa đầy đủ |
| Gemini 2.5 Flash | Sinh kịch bản What-If (FR-2.5) | B | Chuyển sang `TemplateWhatIf` theo đòn tâm lý đã nhận diện; điểm tín nhiệm không bị ảnh hưởng |

<p align="center" id="bang-9"><em>Bảng 9 — Dịch vụ ngoài và cách xử lý khi lỗi.</em></p>

<a id="35-cac-diem-dac-biet-trong-thiet-ke"></a>

### 3.5. Các điểm đặc biệt trong thiết kế

Ngoài hai mẫu kiến trúc tổng thể, thiết kế còn có một số điểm đặc thù xuất phát trực tiếp từ bản chất của bài toán phát hiện lừa đảo.

<a id="351-luu-tru-da-mo-hinh"></a>

#### 3.5.1. Lưu trữ đa mô hình

Hệ thống sử dụng đồng thời hai cơ sở dữ liệu thay vì một. Dữ liệu nghiệp vụ như tài khoản, báo cáo, khiếu nại, nhật ký có cấu trúc bảng rõ ràng, cần ràng buộc toàn vẹn và giao dịch, nên được lưu trên PostgreSQL. Ngược lại, câu hỏi cốt lõi của hệ thống là một định danh có nối tới nút vi phạm trong phạm vi ba bước hay không; truy vấn này trên cơ sở dữ liệu quan hệ cần nhiều phép nối lồng nhau, còn trên Neo4j chỉ là một mẫu đường đi Cypher có độ dài biến thiên. Hai kho được nối với nhau bằng các khóa chung: nút `User` và `ScamReport` mang mã trùng với `users.id` và `scam_reports.id`, còn các nút định danh mang giá trị chuẩn hóa trùng với cột khóa tự nhiên của bảng tương ứng. Dữ liệu chỉ được đưa vào đồ thị sau khi báo cáo được quản trị viên duyệt. Nhờ vậy, đồ thị luôn chỉ chứa thông tin đã kiểm chứng, đúng với yêu cầu chống tố cáo sai của FR-5.

| Tên | Kho dữ liệu (Repository) |
|:---|:---|
| **Mô tả** | Toàn bộ dữ liệu dùng chung được quản lý trong hai kho trung tâm là Neo4j và PostgreSQL; các dịch vụ nghiệp vụ không trao đổi dữ liệu trực tiếp với nhau mà thông qua các kho này. |
| **Sử dụng khi nào** | Khi nhiều thành phần cùng đọc và ghi một khối dữ liệu lớn, tồn tại lâu dài, như đồ thị thực thể được dùng bởi cả dịch vụ kiểm chứng, dịch vụ tố cáo và trang trực quan hóa. |
| **Ưu điểm** | Dịch vụ kiểm chứng và dịch vụ kiểm duyệt độc lập với nhau; một báo cáo vừa được duyệt sẽ có hiệu lực ngay ở lượt kiểm chứng tiếp theo mà không cần thông báo chéo. |
| **Nhược điểm** | Hai kho phải được giữ nhất quán; nhóm xử lý theo mẫu Outbox: giao dịch PostgreSQL đặt `sync_status = PENDING` cùng lúc đổi trạng thái duyệt báo cáo hoặc xử lý khiếu nại, sau đó một tác vụ nền đọc các bản ghi `PENDING`/`FAILED` để ghi lại vào Neo4j bằng `MERGE` (ghi lặp lại không tạo trùng) và ghi nhật ký kiểm toán, nên lỗi giữa chừng không làm lệch hai kho. |

<p align="center" id="bang-10"><em>Bảng 10 — Mẫu kho dữ liệu trong hệ thống.</em></p>

<a id="352-hai-nhanh-xu-ly-va-duong-ong-phan-tich-noi-dung"></a>

#### 3.5.2. Hai nhánh xử lý và đường ống phân tích nội dung

Xuất phát từ hai yêu cầu thời gian rất khác nhau, máy chủ tách xử lý thành hai nhánh. Nhánh nhanh phục vụ `CallScreeningService` trên Android, chỉ chuẩn hóa số máy, tra bảng `phone_numbers` và truy vấn đồ thị tối đa ba bước, nhằm trả kết quả trước khi chuông reo. Nhánh phân tích sâu phục vụ kiểm chứng bài đăng trên web và được tổ chức theo mẫu đường ống và bộ lọc mô tả dưới đây.

Trong nhánh phân tích sâu, một lượt kiểm chứng bài đăng được xử lý như một chuỗi bộ lọc nối tiếp: trích xuất thực thể bằng NER và biểu thức chính quy, giải mã QR, kiểm tra URL, tính pHash cho ảnh, phân loại đòn tâm lý bằng mô hình Transformer (PhoBERT hoặc ViSoBERT, chốt sau thực nghiệm), truy vấn đồ thị, tổng hợp điểm theo công thức ở mục 3.3 của báo cáo phân tích và cuối cùng sinh kịch bản What-If. Mỗi bộ lọc nhận một đối tượng kết quả trung gian, bổ sung phần của mình rồi chuyển tiếp, nên một bộ lọc bị lỗi chỉ làm thiếu điểm thành phần tương ứng chứ không làm hỏng toàn bộ lượt kiểm chứng.

| Tên | Đường ống và bộ lọc (Pipe and Filter) |
|:---|:---|
| **Mô tả** | Dữ liệu đầu vào lần lượt đi qua các bộ lọc trích xuất thực thể, giải mã QR, kiểm tra URL, so khớp pHash, phân loại kịch bản, truy vấn đồ thị, chấm điểm và sinh What-If. |
| **Sử dụng khi nào** | Khi xử lý gồm nhiều bước biến đổi độc lập, có thể bật tắt tùy loại đầu vào: văn bản không cần bước pHash, mã QR không cần bước phân loại đòn tâm lý. |
| **Ưu điểm** | Dễ thêm bộ lọc mới; dễ kiểm thử từng bộ lọc riêng; tái sử dụng chung cho đầu vào từ web và từ Android. |
| **Nhược điểm** | Các bộ lọc phải thống nhất định dạng đối tượng trung gian; thời gian xử lý bằng tổng thời gian các bộ lọc nếu chạy tuần tự. |

<p align="center" id="bang-11"><em>Bảng 11 — Mẫu đường ống và bộ lọc trong hệ thống.</em></p>

<a id="353-cac-mau-thiet-ke-ap-dung"></a>

#### 3.5.3. Các mẫu thiết kế áp dụng

Ở mức thiết kế chi tiết, nhóm áp dụng các mẫu thiết kế hướng đối tượng sau đây cho những vị trí có nhu cầu tách biệt rõ ràng nhất.

| Mẫu thiết kế | Vị trí áp dụng | Lý do lựa chọn |
|:---|:---|:---|
| Façade | Lớp `VerificationService` | Che giấu các bộ phân tích phía sau; ứng dụng web và Android chỉ gọi hai phương thức `verify_single_entity()` cho nhánh nhanh và `verify_post()` cho nhánh sâu. |
| Observer | Dịch vụ cảnh báo SOS và cảnh báo khu vực | Người được bảo hộ là chủ thể, các người bảo hộ là bên quan sát; khi phát SOS, hệ thống duyệt danh sách liên kết có quyền nhận SOS và gửi qua FCM mà không cần biết trước số lượng người nhận. |
| Strategy | Bộ sinh kịch bản What-If; `NLPService` | Hai chiến lược Gemini 2.5 Flash và mẫu quy tắc cài đặt cùng giao diện `WhatIfGenerator`; tương tự, `NLPService` dùng giao diện `TacticClassifier` với hai chiến lược Transformer chính và tuyến tính dự phòng, tự chuyển sang dự phòng khi mô hình chính lỗi hoặc quá thời gian. |
| Adapter | Kết nối Google Safe Browsing, Gemini, FCM | Mỗi dịch vụ ngoài có định dạng riêng; lớp điều hợp chuyển về kiểu dữ liệu nội bộ nên có thể thay nhà cung cấp mà không sửa tầng nghiệp vụ. |
| Repository | `GraphService`, `ConfigRepository`, `LookupRepository` | Tách câu lệnh Cypher và SQL khỏi logic nghiệp vụ, cho phép kiểm thử dịch vụ bằng kho giả lập. |

<p align="center" id="bang-12"><em>Bảng 12 — Các mẫu thiết kế áp dụng trong hệ thống.</em></p>

Bên cạnh đó, ứng dụng Android được tổ chức theo mẫu MVVM chuẩn của Android Jetpack, trong khi ứng dụng web chia thành các thành phần React theo trang và thành phần dùng chung. Cả hai đều không chứa logic chấm điểm, đúng với nguyên tắc tập trung nghiệp vụ ở máy chủ đã nêu ở mục 3.3.

<a id="36-trien-khai"></a>

### 3.6. Triển khai

Hệ thống được triển khai trên hạ tầng đám mây có sẵn chứng chỉ HTTPS. Người dùng truy cập qua trình duyệt hoặc ứng dụng Android; máy chủ nghiệp vụ và hai cơ sở dữ liệu nằm phía sau, không mở trực tiếp ra Internet ngoài cổng API.

![Sơ đồ triển khai](img/deployment.png)

<p align="center" id="hinh-5"><em>Hình 5 — Sơ đồ triển khai theo mô hình khách – chủ.</em></p>

- Điện thoại Android: chạy ứng dụng Module D trên Android 8.0 trở lên; gọi REST API qua HTTPS và nhận thông báo đẩy từ FCM.
- Trình duyệt: chạy ứng dụng Module C trên máy tính hoặc điện thoại; tải ứng dụng từ Vercel và gọi REST API qua HTTPS.
- Vercel: lưu trữ và phân phối ứng dụng Next.js, tự đóng gói lại khi nhánh chính trên GitHub thay đổi; biến môi trường chứa địa chỉ API.
- Nền tảng container: chạy ảnh Docker của máy chủ FastAPI cùng mô hình AI; biến môi trường chứa chuỗi kết nối cơ sở dữ liệu và khóa dịch vụ ngoài.
- Supabase: PostgreSQL cho mười chín bảng nghiệp vụ và kho lưu trữ tệp cho minh chứng, ảnh căn cước đặt ở vùng lưu trữ riêng tư.
- Neo4j Aura: cơ sở dữ liệu đồ thị, kết nối qua giao thức Bolt có mã hóa.

<a id="37-cau-truc-ma-nguon"></a>

### 3.7. Cấu trúc mã nguồn

Mã nguồn được quản lý trong một kho GitHub duy nhất, mỗi thư mục cấp một ứng với một thành phần ở mục 3.4, nhờ vậy có thể đối chiếu trực tiếp tài liệu thiết kế với mã nguồn.

```text
antiscam-system/
├── .github/workflows/   # Tích hợp liên tục: chạy pytest khi có pull request
├── backend/             # Module A, B: máy chủ FastAPI
│   ├── app/
│   │   ├── api/v1/      # Lớp tiếp nhận: các router REST
│   │   ├── core/        # Cấu hình đọc từ biến môi trường
│   │   ├── schemas/     # Hợp đồng dữ liệu Pydantic
│   │   ├── services/    # Lớp dịch vụ: kiểm chứng, chấm điểm, NLP, thị giác, đồ thị
│   │   └── main.py      # Điểm khởi động ứng dụng
│   ├── init-db/         # Tệp SQL khởi tạo lược đồ PostgreSQL
│   └── tests/           # Kiểm thử đơn vị và tích hợp
├── web/                 # Module C: ứng dụng Next.js
├── mobile/              # Module D: ứng dụng Android Kotlin
├── scripts/             # Nạp dữ liệu mẫu đồ thị, sinh sơ đồ
├── docs/                # Tài liệu đề xuất, phân tích, thiết kế, hợp đồng API
└── docker-compose.yml   # Chạy máy chủ, PostgreSQL, Neo4j khi phát triển
```

---

<a id="38-goc-nhin-dong-cua-cac-luong-chinh"></a>

### 3.8. Góc nhìn động của các luồng chính

Hai sơ đồ tuần tự dưới đây bổ sung góc nhìn động cho kiến trúc thành phần ở các mục trên, minh họa trình tự tương tác giữa ứng dụng khách, các lớp của Module B ở Hình 4 và hai kho dữ liệu trong hai luồng nghiệp vụ trọng tâm của hệ thống.

![Sơ đồ tuần tự kiểm chứng bài đăng](img/seq_verify_post.png)

<p align="center" id="hinh-6"><em>Hình 6 — Sơ đồ tuần tự luồng kiểm chứng bài đăng trên web.</em></p>

Khi người dùng dán nội dung bài đăng hoặc tải ảnh lên cổng kiểm chứng, Module C gửi yêu cầu `POST /api/v1/verify/post` tới máy chủ. `VerificationService` bóc tách thực thể rồi lần lượt gọi `VisionService` để giải mã VietQR, tính S_p và S_i; `NLPService` để nhận diện tập đòn tâm lý D và tính S_s qua `TacticClassifier`; `GraphService` để truy vấn Neo4j trong phạm vi `graph_max_hops` bước và tính S_g. Tiếp đó, `ScoringService` đọc trọng số, ngưỡng và nhãn sàn qua `ConfigRepository`, tính điểm tín nhiệm rồi áp lần lượt quy tắc sàn nhãn và quy tắc ghi đè; cờ SOS bật khi điểm tín nhiệm dưới 25 hoặc khi quy tắc ghi đè được áp dụng. Sau cùng, `WhatIfGenerator` gọi Gemini 2.5 Flash, chuyển sang mẫu quy tắc nếu dịch vụ lỗi, và `LookupRepository` ghi kết quả vào `lookup_history` trước khi trả `VerificationResult` về giao diện web.

![Sơ đồ tuần tự cuộc gọi lạ và SOS](img/seq_call_sos.png)

<p align="center" id="hinh-7"><em>Hình 7 — Sơ đồ tuần tự luồng kiểm tra cuộc gọi lạ và phát SOS.</em></p>

Khi có cuộc gọi từ số ngoài danh bạ, `CallScreeningService` trên Module D gửi `POST /api/v1/verify/entity` chỉ mang số điện thoại đã chuẩn hóa. Yêu cầu đi theo nhánh nhanh: tra bảng `phone_numbers`, truy vấn đồ thị qua `GraphService`, chấm điểm và ghi `lookup_history` với kênh `ANDROID_CALL`, toàn bộ dưới 500 ms. Nếu mức rủi ro từ `HIGH_RISK` trở lên, ứng dụng hiển thị cảnh báo đè màn hình và phát âm thanh lớn theo FR-1.3. Nếu cờ SOS được bật, ứng dụng gửi ngay `POST /api/v1/sos/trigger` mà không chờ người dùng thao tác; `SOSService` của Module A tạo `sos_alerts` cùng danh sách `sos_alert_recipients` lấy từ `family_guardians` và `user_devices` trong một giao dịch, đẩy thông báo qua FCM với độ trễ dưới một giây theo FR-1.4 và FR-4.2, rồi cập nhật trạng thái chuyển phát của từng người nhận. Hệ thống không lưu nội dung hay âm thanh cuộc gọi, đúng với NFR-3.

---

<a id="4-thiet-ke-du-lieu"></a>

## 4. THIẾT KẾ DỮ LIỆU

Mục này chuyển mô hình quan niệm ở mục 2 thành thiết kế lưu trữ cụ thể. Theo quyết định lưu trữ đa mô hình ở mục 3.5.1, toàn bộ thực thể được lưu trên PostgreSQL để bảo đảm toàn vẹn và phục vụ tra cứu trực tiếp, trong khi các thực thể định danh, báo cáo đã duyệt và mối kết hợp *liên kết* được nạp thêm thành nút và cạnh trên Neo4j để phục vụ truy vấn đa bước. Lược đồ dưới đây được xây dựng trên lược đồ mười bảy bảng đã có trong mã nguồn của nhóm và hiệu chỉnh cho khớp với báo cáo phân tích yêu cầu; các điểm hiệu chỉnh được tổng hợp ở mục 4.2.6.

<a id="41-so-do-du-lieu"></a>

### 4.1. Sơ đồ dữ liệu

<a id="411-luoc-do-quan-he-tren-postgresql"></a>

#### 4.1.1. Lược đồ quan hệ trên PostgreSQL

Lược đồ gồm mười chín bảng chuẩn hóa tối thiểu ở dạng chuẩn ba, chia thành bốn phân hệ: người dùng, thiết bị và bảo hộ; thực thể định danh; báo cáo, minh chứng và tra cứu; khiếu nại, kiểm toán và cấu hình. Bảng `users` là trung tâm, được tham chiếu bởi hầu hết các bảng nghiệp vụ, còn bảng `scam_reports` liên kết tới đúng một trong bốn bảng định danh thông qua bốn khóa ngoại tùy chọn. Mọi khóa chính có kiểu `uuid` và được sinh tự động bằng hàm `uuid_generate_v4()`.

Mỗi bảng thuộc đúng một module sở hữu. Chỉ module sở hữu được ghi vào bảng; module khác cần thay đổi dữ liệu thì gọi hàm dịch vụ của module sở hữu, và chỉ được đọc bảng của nhau để hiển thị hoặc tính điểm. Quy tắc này giữ ranh giới rõ giữa các module do các thành viên khác nhau phát triển, đồng thời bảo đảm mọi thay đổi nhãn rủi ro đều đi qua cùng một đoạn mã có ghi nhật ký kiểm toán.

| Module | Bảng PostgreSQL | Dữ liệu Neo4j |
|:---|:---|:---|
| A – Tài khoản, tố cáo và quản trị | `users`, `user_devices`, `family_guardians`, `sos_alerts`, `sos_alert_recipients`, `banks`, `incident_categories`, `scam_reports`, `evidence_attachments`, `image_hashes`, `disputes`, `audit_logs`, `system_configs`, `area_alerts` | Không ghi trực tiếp |
| B – Lõi đồ thị và chấm điểm | `bank_accounts`, `phone_numbers`, `social_profiles`, `malicious_domains`, `lookup_history` | Toàn bộ nút và cạnh |
| C, D – Ứng dụng web và Android | Không sở hữu bảng nào; đọc và yêu cầu ghi gián tiếp qua REST API | Chỉ đọc qua API |

<p align="center" id="bang-13"><em>Bảng 13 — Bảng dữ liệu theo module sở hữu.</em></p>

![Lược đồ quan hệ trên PostgreSQL](img/relational.png)

<p align="center" id="hinh-8"><em>Hình 8 — Lược đồ dữ liệu quan hệ trên PostgreSQL.</em></p>

<a id="412-luoc-do-do-thi-tren-neo4j"></a>

#### 4.1.2. Lược đồ đồ thị trên Neo4j

Đồ thị gồm bảy nhãn nút và mười một kiểu cạnh. Nút `ScamReport` chỉ được tạo khi báo cáo tương ứng chuyển sang trạng thái `APPROVED`, rồi nối tới các định danh bị nêu qua nhóm cạnh `TARGETS_*` và tới ảnh vi phạm qua cạnh `CONTAINS_IMAGE`. Các định danh nối với nhau qua những quan hệ quan sát được trong thực tế lừa đảo: hồ sơ mạng xã hội dùng số điện thoại và tài khoản nhận tiền, số điện thoại đi kèm tài khoản, hai số cùng xuất hiện trong một liên hệ, và dòng tiền giữa hai tài khoản theo biên lai. Mọi nút định danh đều có thuộc tính chung `value` chứa giá trị đã chuẩn hóa, nhờ đó truy vấn kiểm chứng có thể tìm nút xuất phát mà không cần biết trước nhãn.

Các cạnh `USES_ACCOUNT`, `USES_PHONE`, `USED_TO_RECEIVE`, `SHARED_CONTACT`, `MONEY_FLOW` được Module B bóc tách từ `scam_reports.description` và `evidence_attachments.ocr_extracted_text` (bằng NER, biểu thức chính quy, giải mã VietQR), quản trị viên xác nhận trên màn hình kiểm duyệt, và chỉ được ghi vào Neo4j trong cùng luồng duyệt báo cáo; vì vậy một báo cáo chỉ nêu đích danh một định danh trong PostgreSQL nhưng vẫn có thể sinh nhiều cạnh giữa các định danh trên đồ thị.

![Lược đồ đồ thị trên Neo4j](img/graph_schema.png)

<p align="center" id="hinh-9"><em>Hình 9 — Lược đồ đồ thị thực thể trên Neo4j.</em></p>

<a id="42-dac-ta-du-lieu"></a>

### 4.2. Đặc tả dữ liệu

<a id="421-danh-sach-cac-bang"></a>

#### 4.2.1. Danh sách các bảng

| STT | Phân hệ | Tên bảng | Diễn giải |
|:---:|:---|:---|:---|
| 1 | Phân hệ người dùng, thiết bị và bảo hộ | `users` | Tài khoản người dùng và quản trị viên |
| 2 |  | `user_devices` | Thiết bị đăng nhập và mã nhận thông báo đẩy |
| 3 |  | `family_guardians` | Quan hệ bảo hộ giữa hai tài khoản |
| 4 |  | `sos_alerts` | Sự kiện SOS phát từ người được bảo hộ |
| 5 |  | `sos_alert_recipients` | Trạng thái chuyển SOS đến từng người bảo hộ |
| 6 | Phân hệ thực thể định danh | `banks` | Danh mục ngân hàng theo mã BIN |
| 7 |  | `bank_accounts` | Tài khoản ngân hàng được ghi nhận |
| 8 |  | `phone_numbers` | Số điện thoại được ghi nhận |
| 9 |  | `social_profiles` | Tài khoản mạng xã hội được ghi nhận |
| 10 |  | `malicious_domains` | Tên miền độc hại |
| 11 | Phân hệ báo cáo, minh chứng và tra cứu | `incident_categories` | Danh mục loại vụ việc lừa đảo |
| 12 |  | `scam_reports` | Báo cáo tố cáo của cộng đồng |
| 13 |  | `evidence_attachments` | Minh chứng đính kèm báo cáo |
| 14 |  | `image_hashes` | Mã băm tri giác của ảnh vi phạm |
| 15 |  | `lookup_history` | Lượt kiểm chứng và kết quả chấm điểm |
| 16 |  | `area_alerts` | Cảnh báo phát sóng theo khu vực |
| 17 | Phân hệ khiếu nại, kiểm toán và cấu hình | `disputes` | Khiếu nại của chủ tài khoản bị tố cáo |
| 18 |  | `audit_logs` | Nhật ký kiểm toán thao tác quản trị |
| 19 |  | `system_configs` | Tham số chấm điểm và cảnh báo |

<p align="center" id="bang-14"><em>Bảng 14 — Danh sách các bảng dữ liệu trên PostgreSQL.</em></p>


<a id="422-dac-ta-chi-tiet-cac-bang"></a>

#### 4.2.2. Đặc tả chi tiết các bảng

Mỗi bảng dưới đây được đặc tả theo năm thông tin gồm tên thuộc tính, kiểu dữ liệu, ràng buộc giá trị, khóa và diễn giải. Ký hiệu PK chỉ khóa chính, FK chỉ khóa ngoại kèm bảng được tham chiếu. Về toàn vẹn, các ràng buộc được đặt ngay trong cơ sở dữ liệu thay vì chỉ kiểm tra ở mã nguồn: khóa ngoại dùng `ON DELETE RESTRICT` cho danh mục, `CASCADE` cho dữ liệu phụ thuộc như minh chứng và người nhận SOS, `SET NULL` cho tham chiếu tới người dùng để giữ lịch sử khi tài khoản bị xóa; các cột trạng thái và phân loại dùng ràng buộc `CHECK`; mọi thời điểm lưu kiểu `timestamptz`. Ba thao tác nhiều bước được thực hiện trong một giao dịch: duyệt báo cáo, gồm đổi trạng thái, cập nhật bảng định danh, đặt `sync_status = PENDING` và ghi nhật ký, sau đó một tác vụ nền đọc các bản ghi `PENDING`/`FAILED` để ghi lại vào Neo4j bằng `MERGE` (ghi lặp lại không tạo trùng) nên lỗi giữa chừng không làm lệch hai kho; gửi SOS, gồm tạo cảnh báo và danh sách người nhận; xử lý khiếu nại, gồm đổi trạng thái khiếu nại, báo cáo, đặt `sync_status = PENDING` và cập nhật nhãn thực thể. Ba bảng định danh `bank_accounts`, `phone_numbers`, `social_profiles` có chung nhóm sáu thuộc tính theo dõi rủi ro từ `risk_level` đến `created_at`, hiện thực các thuộc tính của siêu lớp Thực thể định danh.

Khi chuyển từ mô hình quan niệm EER ở mục 2 sang lược đồ quan hệ: (a) mối kết hợp *đánh giá* giữa Lượt kiểm chứng và Thực thể định danh (0..1) được hiện thực bằng tham chiếu mềm `entity_type` + `entity_value` trong `lookup_history`, vì giá trị kiểm chứng có thể chưa có trong bảng định danh và lượt từ văn bản tự do không trỏ tới thực thể nào; (b) ràng buộc "ít nhất một minh chứng loại `BANK_TRANSFER_RECEIPT`" của FR-5.1 không biểu diễn được bằng khóa ngoại nên được kiểm tra ở tầng dịch vụ khi tiếp nhận báo cáo; (c) `audit_logs` và `system_configs` là hai bảng hệ thống không có trong mô hình quan niệm, phục vụ FR-5.5, FR-5.6 và NFR-7.

**4.2.2.1. Bảng `users`:** Tài khoản người dùng và quản trị viên.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL, mặc định uuid_generate_v4() | PK | Mã người dùng |
| `full_name` | varchar(100) | NOT NULL |  | Họ tên hiển thị |
| `phone` | varchar(20) | NOT NULL, UNIQUE |  | Số điện thoại đăng nhập |
| `email` | varchar(100) | UNIQUE |  | Email |
| `hashed_password` | varchar(255) | NOT NULL |  | Mật khẩu đã băm bằng bcrypt |
| `role` | varchar(20) | ∈ {user, admin}, mặc định user |  | Vai trò theo FR-0.1 |
| `status` | varchar(20) | ∈ {active, suspended, banned}, mặc định active |  | Hoạt động, khóa tạm hoặc khóa vĩnh viễn |
| `suspended_until` | timestamptz | Chỉ khác NULL khi status = suspended |  | Thời điểm hết hạn khóa tạm |
| `avatar_url` | text | NULL |  | Ảnh đại diện |
| `last_lat` | double precision | ∈ [−90, 90] |  | Vĩ độ gần nhất, dùng cho phát sóng khu vực |
| `last_lng` | double precision | ∈ [−180, 180] |  | Kinh độ gần nhất |
| `community_group` | varchar(100) | NULL |  | Phân nhóm trường đại học hoặc ký túc xá |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |
| `updated_at` | timestamptz | NOT NULL |  | Thời điểm cập nhật |

<p align="center" id="bang-15"><em>Bảng 15 — Đặc tả bảng users.</em></p>

**4.2.2.2. Bảng `user_devices`:** Thiết bị đăng nhập và mã nhận thông báo đẩy.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã thiết bị |
| `user_id` | uuid | NOT NULL, ON DELETE CASCADE | FK → users.id | Chủ thiết bị |
| `device_uuid` | varchar(100) | NOT NULL |  | Định danh thiết bị |
| `fcm_token` | text | NOT NULL, UNIQUE |  | Mã nhận thông báo của Firebase |
| `device_model` | varchar(100) | NULL |  | Dòng máy |
| `os_name` | varchar(30) | ∈ {android, ios, web}, mặc định android |  | Hệ điều hành |
| `os_version` | varchar(50) | NULL |  | Phiên bản hệ điều hành |
| `is_active` | boolean | mặc định true |  | Thiết bị còn hiệu lực |
| `last_active_at` | timestamptz | NULL |  | Lần hoạt động gần nhất |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-16"><em>Bảng 16 — Đặc tả bảng user_devices.</em></p>

**4.2.2.3. Bảng `family_guardians`:** Quan hệ bảo hộ giữa hai tài khoản.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã liên kết |
| `user_id` | uuid | NOT NULL, UNIQUE(user_id, guardian_id) | FK → users.id | Người được bảo hộ |
| `guardian_id` | uuid | NOT NULL, khác user_id | FK → users.id | Người bảo hộ |
| `relationship` | varchar(50) | NOT NULL |  | Quan hệ, ví dụ con, cháu |
| `is_confirmed` | boolean | mặc định false |  | Người bảo hộ đã chấp nhận |
| `can_receive_sos` | boolean | mặc định true |  | Quyền nhận SOS |
| `can_view_history` | boolean | mặc định false |  | Quyền xem lịch sử cảnh báo |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-17"><em>Bảng 17 — Đặc tả bảng family_guardians.</em></p>

**4.2.2.4. Bảng `sos_alerts`:** Sự kiện SOS phát từ người được bảo hộ.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã SOS |
| `user_id` | uuid | NOT NULL | FK → users.id | Người phát SOS |
| `trigger_source` | varchar(50) | ∈ {CALL_SCREENER, MANUAL_BUTTON, RISKY_TRANSACTION} |  | Nguồn kích hoạt |
| `suspicious_value` | varchar(100) | NULL |  | Số máy hoặc số tài khoản nghi vấn |
| `credit_score` | double precision | NOT NULL, ∈ [0, 100] |  | Điểm tín nhiệm tại thời điểm kích hoạt |
| `lat` | double precision | NULL |  | Vĩ độ |
| `lng` | double precision | NULL |  | Kinh độ |
| `address` | text | NULL |  | Địa chỉ ước lượng |
| `status` | varchar(30) | ∈ {ACTIVE, ACKNOWLEDGED, RESOLVED, FALSE_ALARM} |  | Trạng thái xử lý |
| `resolved_at` | timestamptz | NULL |  | Thời điểm kết thúc |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-18"><em>Bảng 18 — Đặc tả bảng sos_alerts.</em></p>

**4.2.2.5. Bảng `sos_alert_recipients`:** Trạng thái chuyển SOS đến từng người bảo hộ.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã bản ghi |
| `alert_id` | uuid | NOT NULL, ON DELETE CASCADE | FK → sos_alerts.id | SOS được chuyển |
| `guardian_id` | uuid | NOT NULL | FK → users.id | Người bảo hộ nhận |
| `fcm_message_id` | varchar(100) | NULL |  | Mã tin nhắn do FCM trả về |
| `delivery_status` | varchar(30) | ∈ {PENDING, SENT, DELIVERED, FAILED} |  | Trạng thái chuyển phát |
| `delivered_at` | timestamptz | NULL |  | Thời điểm đến thiết bị |
| `read_at` | timestamptz | NULL, ≥ delivered_at |  | Thời điểm người bảo hộ mở |

<p align="center" id="bang-19"><em>Bảng 19 — Đặc tả bảng sos_alert_recipients.</em></p>

**4.2.2.6. Bảng `banks`:** Danh mục ngân hàng theo mã BIN.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã ngân hàng nội bộ |
| `bin` | varchar(10) | NOT NULL, UNIQUE |  | Mã BIN Napas |
| `code` | varchar(20) | NOT NULL, UNIQUE |  | Mã viết tắt, ví dụ VCB |
| `short_name` | varchar(50) | NOT NULL |  | Tên ngắn |
| `name` | varchar(200) | NOT NULL |  | Tên đầy đủ |
| `logo_url` | text | NULL |  | Biểu trưng |
| `account_no_regex` | varchar(100) | NULL |  | Mẫu biểu thức chính quy nhận diện số tài khoản của ngân hàng, phục vụ bóc tách thực thể (FR-5.4) |
| `is_napas_supported` | boolean | mặc định true |  | Hỗ trợ VietQR |
| `is_active` | boolean | mặc định true |  | Còn sử dụng |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-20"><em>Bảng 20 — Đặc tả bảng banks.</em></p>

**4.2.2.7. Bảng `bank_accounts`:** Tài khoản ngân hàng được ghi nhận.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã tài khoản |
| `bank_id` | uuid | NOT NULL, ON DELETE RESTRICT | FK → banks.id | Ngân hàng mở tài khoản |
| `account_number` | varchar(50) | NOT NULL, UNIQUE(bank_id, account_number) |  | Số tài khoản |
| `account_holder_name` | varchar(150) | NULL |  | Tên chủ tài khoản |
| `risk_level` | varchar(20) | ∈ {UNKNOWN, SAFE, CAUTION, HIGH_RISK, CRITICAL}, mặc định UNKNOWN |  | Nhãn rủi ro hiện tại; UNKNOWN khi chưa từng được chấm điểm |
| `total_reports` | int | ≥ 0, mặc định 0 |  | Số báo cáo đã duyệt nêu thực thể |
| `is_blacklisted` | boolean | NOT NULL, mặc định false |  | Thuộc danh sách đen |
| `first_reported_at` | timestamptz | NULL |  | Lần đầu bị báo cáo |
| `last_reported_at` | timestamptz | NULL, ≥ first_reported_at |  | Lần gần nhất bị báo cáo |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-21"><em>Bảng 21 — Đặc tả bảng bank_accounts.</em></p>

**4.2.2.8. Bảng `phone_numbers`:** Số điện thoại được ghi nhận.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã bản ghi |
| `phone_number` | varchar(20) | NOT NULL, UNIQUE, đã chuẩn hóa |  | Số điện thoại |
| `carrier` | varchar(50) | NULL |  | Nhà mạng |
| `telecom_type` | varchar(30) | ∈ {MOBILE, LANDLINE, VOIP, HOTLINE} |  | Loại thuê bao |
| `risk_level` | varchar(20) | ∈ {UNKNOWN, SAFE, CAUTION, HIGH_RISK, CRITICAL}, mặc định UNKNOWN |  | Nhãn rủi ro hiện tại; UNKNOWN khi chưa từng được chấm điểm |
| `total_reports` | int | ≥ 0, mặc định 0 |  | Số báo cáo đã duyệt nêu thực thể |
| `is_blacklisted` | boolean | NOT NULL, mặc định false |  | Thuộc danh sách đen |
| `first_reported_at` | timestamptz | NULL |  | Lần đầu bị báo cáo |
| `last_reported_at` | timestamptz | NULL, ≥ first_reported_at |  | Lần gần nhất bị báo cáo |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-22"><em>Bảng 22 — Đặc tả bảng phone_numbers.</em></p>

**4.2.2.9. Bảng `social_profiles`:** Tài khoản mạng xã hội được ghi nhận.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã bản ghi |
| `platform` | varchar(20) | ∈ {FACEBOOK, ZALO, TIKTOK, TELEGRAM, OTHER} |  | Nền tảng |
| `profile_url` | varchar(255) | NOT NULL, UNIQUE, đã chuẩn hóa |  | Đường dẫn hồ sơ |
| `display_name` | varchar(150) | NULL |  | Tên hiển thị |
| `risk_level` | varchar(20) | ∈ {UNKNOWN, SAFE, CAUTION, HIGH_RISK, CRITICAL}, mặc định UNKNOWN |  | Nhãn rủi ro hiện tại; UNKNOWN khi chưa từng được chấm điểm |
| `total_reports` | int | ≥ 0, mặc định 0 |  | Số báo cáo đã duyệt nêu thực thể |
| `is_blacklisted` | boolean | NOT NULL, mặc định false |  | Thuộc danh sách đen |
| `first_reported_at` | timestamptz | NULL |  | Lần đầu bị báo cáo |
| `last_reported_at` | timestamptz | NULL, ≥ first_reported_at |  | Lần gần nhất bị báo cáo |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-23"><em>Bảng 23 — Đặc tả bảng social_profiles.</em></p>

**4.2.2.10. Bảng `malicious_domains`:** Tên miền độc hại.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã bản ghi |
| `domain` | varchar(255) | NOT NULL, UNIQUE, chữ thường |  | Tên miền |
| `original_url` | text | NULL |  | Đường dẫn gốc được báo cáo |
| `threat_type` | varchar(50) | ∈ {PHISHING, FAKE_BANK, MALWARE, SCAM_ECOMMERCE} |  | Loại đe dọa |
| `target_brand` | varchar(100) | NULL |  | Thương hiệu bị giả mạo |
| `is_active` | boolean | mặc định true |  | Còn hiệu lực |
| `reported_count` | int | ≥ 1, mặc định 1 |  | Số lần bị báo cáo |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-24"><em>Bảng 24 — Đặc tả bảng malicious_domains.</em></p>

**4.2.2.11. Bảng `incident_categories`:** Danh mục loại vụ việc lừa đảo.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã loại |
| `code` | varchar(50) | NOT NULL, UNIQUE |  | Mã loại, ví dụ RENTAL_DEPOSIT |
| `name` | varchar(150) | NOT NULL |  | Tên loại vụ việc |
| `description` | text | NULL |  | Mô tả |
| `base_penalty_score` | double precision | ∈ [0, 100], mặc định 25 |  | Điểm phạt cộng đồng gốc |
| `is_active` | boolean | mặc định true |  | Còn sử dụng |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-25"><em>Bảng 25 — Đặc tả bảng incident_categories.</em></p>

**4.2.2.12. Bảng `scam_reports`:** Báo cáo tố cáo của cộng đồng.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã báo cáo |
| `reporter_id` | uuid | NULL, ON DELETE SET NULL | FK → users.id | Người tố cáo |
| `category_id` | uuid | NULL | FK → incident_categories.id | Loại vụ việc |
| `entity_type` | varchar(30) | ∈ {bank_account, phone_number, domain, social_profile} |  | Loại thực thể bị tố cáo |
| `entity_value` | varchar(255) | NOT NULL |  | Giá trị thực thể như người dùng nhập |
| `bank_account_id` | uuid | NULL | FK → bank_accounts.id | Liên kết khi entity_type = bank_account |
| `phone_number_id` | uuid | NULL | FK → phone_numbers.id | Liên kết khi entity_type = phone_number |
| `social_profile_id` | uuid | NULL | FK → social_profiles.id | Liên kết khi entity_type = social_profile |
| `domain_id` | uuid | NULL, đúng một trong bốn khóa ngoại khác NULL | FK → malicious_domains.id | Liên kết khi entity_type = domain |
| `title` | varchar(250) | NOT NULL |  | Tiêu đề |
| `description` | text | NOT NULL |  | Mô tả vụ việc |
| `scam_amount` | numeric(15,2) | ≥ 0, mặc định 0 |  | Số tiền thiệt hại |
| `status` | varchar(30) | ∈ {PENDING, APPROVED, REJECTED, DISPUTED} |  | Trạng thái kiểm duyệt |
| `reviewer_id` | uuid | NULL | FK → users.id | Quản trị viên duyệt |
| `reviewer_note` | text | NULL |  | Ghi chú khi duyệt |
| `reviewed_at` | timestamptz | NULL |  | Thời điểm duyệt |
| `sync_status` | varchar(20) | NULL, ∈ {PENDING, SYNCED, FAILED} |  | Trạng thái đồng bộ sang Neo4j: NULL khi chưa cần đồng bộ, PENDING ngay khi giao dịch duyệt được commit, SYNCED khi ghi Neo4j thành công, FAILED khi hết số lần thử |
| `lat` | double precision | NULL |  | Vĩ độ nơi phát sinh |
| `lng` | double precision | NULL |  | Kinh độ nơi phát sinh |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-26"><em>Bảng 26 — Đặc tả bảng scam_reports.</em></p>

**4.2.2.13. Bảng `evidence_attachments`:** Minh chứng đính kèm báo cáo.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã minh chứng |
| `report_id` | uuid | NOT NULL, ON DELETE CASCADE | FK → scam_reports.id | Báo cáo sở hữu |
| `file_type` | varchar(50) | ∈ {BANK_TRANSFER_RECEIPT, CHAT_LOG_SCREENSHOT, CONTRACT_IMAGE, VOICE_RECORDING} |  | Loại minh chứng |
| `file_url` | text | NOT NULL |  | Đường dẫn tệp trên kho lưu trữ |
| `file_size_bytes` | bigint | > 0 |  | Kích thước tệp |
| `ocr_extracted_text` | text | NULL |  | Văn bản trích từ biên lai |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-27"><em>Bảng 27 — Đặc tả bảng evidence_attachments.</em></p>

**4.2.2.14. Bảng `image_hashes`:** Mã băm tri giác của ảnh vi phạm.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã bản ghi |
| `report_id` | uuid | NOT NULL, ON DELETE CASCADE | FK → scam_reports.id | Báo cáo gốc |
| `attachment_id` | uuid | NULL | FK → evidence_attachments.id | Tệp ảnh gốc |
| `phash` | char(16) | NOT NULL, 16 ký tự hex |  | pHash 64 bit; khoảng cách Hamming tính trong `VisionService` bằng thư viện imagehash |
| `image_url` | text | NOT NULL |  | Đường dẫn ảnh |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-28"><em>Bảng 28 — Đặc tả bảng image_hashes.</em></p>

**4.2.2.15. Bảng `lookup_history`:** Lượt kiểm chứng và kết quả chấm điểm.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã lượt |
| `user_id` | uuid | NULL, ON DELETE SET NULL | FK → users.id | Người thực hiện |
| `channel` | varchar(30) | ∈ {WEB, ANDROID_CALL, ANDROID_NOTIFICATION, ANDROID_LOOKUP} |  | Kênh phát sinh |
| `entity_type` | varchar(30) | ∈ {bank_account, phone_number, social_profile, domain, vietqr, image, text} |  | Loại đầu vào |
| `entity_value` | varchar(255) | NOT NULL; `entity_type` ≠ text khi `channel` thuộc nhóm ANDROID_* |  | Định danh đã tách và chuẩn hóa (SĐT, STK, URL, chuỗi VietQR); riêng `entity_type` = text lưu trích đoạn bài đăng công khai do người dùng tự dán trên web — kênh Android không bao giờ lưu nội dung tin nhắn hay cuộc gọi (NFR-3) |
| `credit_score` | double precision | NOT NULL, ∈ [0, 100] |  | Điểm tín nhiệm |
| `risk_level` | varchar(30) | ∈ {SAFE, CAUTION, HIGH_RISK, CRITICAL} |  | Mức rủi ro |
| `penalty_breakdown` | jsonb | NULL |  | Bốn điểm phạt thành phần và đòn tâm lý |
| `what_if_text` | text | NULL |  | Kịch bản What-If đã sinh |
| `ip_address` | varchar(45) | NULL |  | Địa chỉ IP |
| `lat` | double precision | NULL |  | Vĩ độ |
| `lng` | double precision | NULL |  | Kinh độ |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-29"><em>Bảng 29 — Đặc tả bảng lookup_history.</em></p>

**4.2.2.16. Bảng `area_alerts`:** Cảnh báo phát sóng theo khu vực.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã cảnh báo |
| `report_id` | uuid | NOT NULL | FK → scam_reports.id | Báo cáo đã duyệt làm căn cứ |
| `lat` | double precision | NOT NULL |  | Vĩ độ tâm |
| `lng` | double precision | NOT NULL |  | Kinh độ tâm |
| `radius_m` | int | > 0, mặc định 3000 |  | Bán kính phát sóng (mét) |
| `community_group` | varchar(100) | NULL |  | Phân nhóm nhận cảnh báo |
| `content` | text | NOT NULL |  | Nội dung cảnh báo |
| `recipient_count` | int | ≥ 0 |  | Số thiết bị đã gửi |
| `sent_at` | timestamptz | NOT NULL |  | Thời điểm phát |

<p align="center" id="bang-30"><em>Bảng 30 — Đặc tả bảng area_alerts.</em></p>

**4.2.2.17. Bảng `disputes`:** Khiếu nại của chủ tài khoản bị tố cáo.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã khiếu nại |
| `report_id` | uuid | NOT NULL, ON DELETE CASCADE | FK → scam_reports.id | Báo cáo bị khiếu nại |
| `applicant_id` | uuid | NULL | FK → users.id | Người khiếu nại nếu có tài khoản |
| `applicant_name` | varchar(100) | NOT NULL |  | Họ tên người khiếu nại |
| `applicant_phone` | varchar(20) | NOT NULL |  | Số điện thoại liên hệ |
| `citizen_id_hash` | varchar(64) | NOT NULL |  | Giá trị băm SHA-256 của số CCCD |
| `reason` | text | NOT NULL |  | Lý do khiếu nại |
| `citizen_id_front_url` | text | NOT NULL, kho lưu trữ riêng tư |  | Ảnh mặt trước CCCD |
| `citizen_id_back_url` | text | NOT NULL, kho lưu trữ riêng tư |  | Ảnh mặt sau CCCD |
| `bank_confirmation_url` | text | NULL |  | Xác nhận chính chủ từ ngân hàng |
| `status` | varchar(30) | ∈ {PROCESSING, ACCEPTED, REJECTED} |  | Trạng thái xử lý |
| `deadline_at` | timestamptz | NOT NULL, = created_at + 48 giờ làm việc |  | Hạn xử lý theo FR-5.3 |
| `reviewer_id` | uuid | NULL | FK → users.id | Quản trị viên xử lý |
| `resolution_note` | text | NULL |  | Kết luận |
| `resolved_at` | timestamptz | NULL |  | Thời điểm kết thúc |
| `sync_status` | varchar(20) | NULL, ∈ {PENDING, SYNCED, FAILED} |  | Trạng thái đồng bộ sang Neo4j: NULL khi chưa cần đồng bộ, PENDING ngay khi giao dịch xử lý khiếu nại được commit, SYNCED khi ghi Neo4j thành công, FAILED khi hết số lần thử |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-31"><em>Bảng 31 — Đặc tả bảng disputes.</em></p>

**4.2.2.18. Bảng `audit_logs`:** Nhật ký kiểm toán thao tác quản trị.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã nhật ký |
| `actor_id` | uuid | NULL | FK → users.id | Người thực hiện |
| `action` | varchar(50) | NOT NULL |  | Hành động, ví dụ APPROVE_REPORT |
| `target_table` | varchar(50) | NOT NULL |  | Bảng bị tác động |
| `target_id` | uuid | NOT NULL |  | Mã bản ghi bị tác động |
| `old_values` | jsonb | NULL |  | Giá trị trước |
| `new_values` | jsonb | NULL |  | Giá trị sau |
| `ip_address` | varchar(45) | NULL |  | Địa chỉ IP |
| `user_agent` | text | NULL |  | Trình duyệt |
| `created_at` | timestamptz | NOT NULL, mặc định now() |  | Thời điểm tạo bản ghi |

<p align="center" id="bang-32"><em>Bảng 32 — Đặc tả bảng audit_logs.</em></p>

**4.2.2.19. Bảng `system_configs`:** Tham số chấm điểm và cảnh báo.

| Thuộc tính | Kiểu | Ràng buộc | Khóa | Diễn giải |
|:---|:---|:---|:---|:---|
| `id` | uuid | NOT NULL | PK | Mã tham số |
| `config_key` | varchar(100) | NOT NULL, UNIQUE |  | Tên tham số |
| `config_value` | varchar(255) | NOT NULL |  | Giá trị dạng chuỗi |
| `value_type` | varchar(20) | ∈ {FLOAT, INT, STRING, BOOLEAN, JSON} |  | Kiểu để chuyển đổi giá trị |
| `description` | text | NULL |  | Diễn giải |
| `updated_by` | uuid | NULL | FK → users.id | Quản trị viên cập nhật |
| `updated_at` | timestamptz | NOT NULL |  | Thời điểm cập nhật |

<p align="center" id="bang-33"><em>Bảng 33 — Đặc tả bảng system_configs.</em></p>

**Chỉ mục:** Ngoài chỉ mục khóa chính và ràng buộc `UNIQUE` đã nêu trong các bảng trên, lược đồ thiết kế bổ sung các chỉ mục phục vụ truy vấn thường xuyên gồm: `scam_reports(status, created_at)` cho hàng đợi kiểm duyệt; bốn cột khóa ngoại định danh của `scam_reports` (`bank_account_id`, `phone_number_id`, `social_profile_id`, `domain_id`); `lookup_history(user_id, created_at)` cho lịch sử kiểm chứng; `disputes(status, deadline_at)` cho hạn xử lý 48 giờ; `users(community_group)` cho phát sóng cảnh báo khu vực; `sos_alert_recipients(alert_id)`; và chỉ mục một phần `scam_reports(sync_status) WHERE sync_status IN ('PENDING', 'FAILED')` cho tác vụ đồng bộ sang Neo4j.


<a id="423-cau-truc-du-lieu-json"></a>

#### 4.2.3. Cấu trúc dữ liệu JSON

Ba cột kiểu `jsonb` lưu dữ liệu có cấu trúc linh hoạt. Cột `lookup_history.penalty_breakdown` lưu bốn điểm phạt thành phần theo đúng ký hiệu của công thức ở mục 3.3 báo cáo phân tích, cùng độ sâu đường đi trên đồ thị và danh sách đòn tâm lý mà bộ phân loại đòn tâm lý nhận diện, phục vụ phần giải thích kết quả của U009. Ví dụ:

```json
{
  "S_g": 80, "S_p": 60, "S_i": 0, "S_s": 99,
  "graph_depth": 2,
  "model_version": "nlp-tactics-v1",
  "tactics": [
    { "tactic": "URGENCY",   "prob": 0.91, "span": "chuyển cọc trong 30 phút để giữ phòng" },
    { "tactic": "AUTHORITY", "prob": 0.64, "span": "bên công an phường đã xác nhận" }
  ]
}
```

Giả sử cả hai đòn đều vượt ngưỡng τ_j, S_s = min(100, round(100·0,91 + 8·(2 − 1))) = 99 (mục 4.3). Tổng điểm phạt bằng 0,40·80 + 0,25·60 + 0,15·0 + 0,20·99 = 66,8, nên `credit_score` = 33, tương ứng HIGH_RISK theo thang điểm; sàn nhãn của hai đòn tâm lý cũng là HIGH_RISK. Vì `graph_depth` = 2 không vượt `graph_max_hops` = 3, quy tắc ghi đè đặt `risk_level` là CRITICAL và bật cờ SOS. Cặp cột `audit_logs.old_values` và `audit_logs.new_values` lưu giá trị trước và sau của thao tác quản trị, ví dụ khi khóa tạm một tài khoản theo FR-5.6:

```json
{ "status": "active" }
{ "status": "suspended", "suspended_until": "2026-12-09T00:00:00+07:00" }
```

<a id="424-du-lieu-khoi-tao-cua-bang-tham-so"></a>

#### 4.2.4. Dữ liệu khởi tạo của bảng tham số

Bảng `system_configs` được khởi tạo với các giá trị đã chốt trong báo cáo phân tích; quản trị viên điều chỉnh qua U015 và mỗi lần điều chỉnh đều được ghi vào `audit_logs`. Tổng bốn trọng số `w_*` được kiểm tra bằng 1,00, ba ngưỡng phải thỏa `threshold_high_risk` < `threshold_caution` < `threshold_safe`, và hai nhãn sàn `text_floor_one_tactic`, `text_floor_multi_tactic` phải thấp hơn `CRITICAL` ở tầng dịch vụ trước khi lưu.

| config_key | config_value | value_type | description |
|:---|:---:|:---:|:---|
| `w_graph` | 0.40 | FLOAT | Trọng số điểm phạt đồ thị liên kết S_g |
| `w_payment` | 0.25 | FLOAT | Trọng số điểm phạt bất thường thanh toán S_p |
| `w_image` | 0.15 | FLOAT | Trọng số điểm phạt trùng lặp ảnh S_i |
| `w_script` | 0.20 | FLOAT | Trọng số điểm phạt kịch bản thao túng S_s |
| `script_combo_bonus` | 8 | INT | Điểm phạt cộng thêm cho mỗi đòn tâm lý phối hợp |
| `text_floor_one_tactic` | CAUTION | STRING | Nhãn tối thiểu khi phát hiện một đòn tâm lý |
| `text_floor_multi_tactic` | HIGH_RISK | STRING | Nhãn tối thiểu khi phát hiện từ hai đòn tâm lý |
| `threshold_safe` | 80 | INT | Ngưỡng dưới của mức An toàn |
| `threshold_caution` | 50 | INT | Ngưỡng dưới của mức Cần thận trọng |
| `threshold_high_risk` | 25 | INT | Ngưỡng dưới của mức Nguy cơ cao, dưới ngưỡng này là Cực kỳ nguy hiểm |
| `phash_max_distance` | 10 | INT | Ngưỡng khoảng cách Hamming coi là trùng ảnh |
| `graph_max_hops` | 3 | INT | Số bước tối đa khi truy vấn đồ thị |
| `broadcast_radius_m` | 3000 | INT | Bán kính phát sóng cảnh báo khu vực |
| `dispute_deadline_hours` | 48 | INT | Hạn xử lý khiếu nại tính theo giờ làm việc |

<p align="center" id="bang-34"><em>Bảng 34 — Giá trị khởi tạo của bảng system_configs.</em></p>

<a id="425-dac-ta-nut-va-canh-tren-neo4j"></a>

#### 4.2.5. Đặc tả nút và cạnh trên Neo4j

Mỗi nhãn nút định danh có ràng buộc `UNIQUE` trên thuộc tính `value`, nhờ đó thao tác `MERGE` không tạo nút trùng khi cùng một số điện thoại xuất hiện trong nhiều báo cáo.

| Nhãn | Ý nghĩa | Thuộc tính | Kiểu | Ràng buộc | Diễn giải |
|:---|:---|:---|:---|:---|:---|
| `User` | Người dùng đã gửi báo cáo được duyệt | `user_id` | String | UNIQUE, NOT NULL | Trùng users.id |
| `PhoneNumber` | Số điện thoại | `value` | String | UNIQUE, NOT NULL, dạng 0xxxxxxxxx | Số đã chuẩn hóa |
|  |  | `carrier` | String | NULL | Nhà mạng |
|  |  | `risk_level` | String | Như phone_numbers.risk_level | Nhãn rủi ro |
| `BankAccount` | Tài khoản ngân hàng | `value` | String | UNIQUE, NOT NULL, = bank_bin + ":" + account_number | Khóa ghép |
|  |  | `account_number` | String | NOT NULL | Số tài khoản |
|  |  | `bank_bin` | String | NOT NULL | Mã BIN |
|  |  | `account_name` | String | NULL | Tên chủ tài khoản |
|  |  | `risk_level` | String | Như bank_accounts.risk_level | Nhãn rủi ro |
| `SocialProfile` | Tài khoản mạng xã hội | `value` | String | UNIQUE, NOT NULL | profile_url đã chuẩn hóa |
|  |  | `platform` | String | NOT NULL | Nền tảng |
|  |  | `profile_name` | String | NULL | Tên hiển thị |
| `Domain` | Tên miền | `value` | String | UNIQUE, NOT NULL, chữ thường | Tên miền |
|  |  | `threat_type` | String | Như malicious_domains.threat_type | Loại đe dọa |
| `ImageHash` | Mã băm ảnh vi phạm | `value` | String | UNIQUE, NOT NULL, 16 ký tự hex | pHash 64 bit |
| `ScamReport` | Báo cáo tố cáo đã được duyệt | `report_id` | String | UNIQUE, NOT NULL | Trùng scam_reports.id |
|  |  | `incident_type` | String | NOT NULL | Mã loại vụ việc |
|  |  | `title` | String | NOT NULL | Tiêu đề |
|  |  | `status` | String | = APPROVED | Chỉ báo cáo đã duyệt mới được nạp |
|  |  | `approved_at` | DateTime | NOT NULL | Thời điểm duyệt |

<p align="center" id="bang-35"><em>Bảng 35 — Đặc tả các nhãn nút trên Neo4j.</em></p>


| Kiểu cạnh | Hướng | Thuộc tính | Ý nghĩa |
|:---|:---|:---|:---|
| `SUBMITS` | User → ScamReport | Không có | Người dùng gửi báo cáo |
| `TARGETS_ACCOUNT` | ScamReport → BankAccount | Không có | Báo cáo nêu tài khoản ngân hàng |
| `TARGETS_PHONE` | ScamReport → PhoneNumber | Không có | Báo cáo nêu số điện thoại |
| `TARGETS_PROFILE` | ScamReport → SocialProfile | Không có | Báo cáo nêu tài khoản mạng xã hội |
| `TARGETS_DOMAIN` | ScamReport → Domain | Không có | Báo cáo nêu tên miền |
| `CONTAINS_IMAGE` | ScamReport → ImageHash | Không có | Báo cáo chứa ảnh vi phạm |
| `USES_ACCOUNT` | SocialProfile → BankAccount | first_seen: DateTime | Hồ sơ mạng xã hội yêu cầu chuyển tiền vào tài khoản |
| `USES_PHONE` | SocialProfile → PhoneNumber | first_seen: DateTime | Hồ sơ mạng xã hội dùng số điện thoại liên hệ |
| `USED_TO_RECEIVE` | PhoneNumber → BankAccount | first_seen: DateTime | Số điện thoại đi kèm tài khoản nhận tiền |
| `SHARED_CONTACT` | PhoneNumber → PhoneNumber | source: String | Hai số cùng xuất hiện trong một liên hệ hoặc bài đăng |
| `MONEY_FLOW` | BankAccount → BankAccount | amount: Float (≥ 0), at: DateTime | Dòng tiền ghi nhận từ biên lai đã duyệt |

<p align="center" id="bang-36"><em>Bảng 36 — Đặc tả các kiểu cạnh trên Neo4j.</em></p>


Truy vấn cốt lõi của FR-3 tìm đường đi ngắn nhất từ một định danh cần kiểm chứng tới báo cáo vi phạm gần nhất trong phạm vi ba bước. Độ dài đường đi được quy đổi thành điểm phạt S_g, còn các nút trên đường đi được trả về để Cytoscape.js hiển thị chuỗi liên kết:

```cypher
MATCH (target {value: $value})
WHERE target:PhoneNumber OR target:BankAccount OR target:SocialProfile OR target:Domain
MATCH path = shortestPath((target)-[:TARGETS_ACCOUNT|TARGETS_PHONE|TARGETS_PROFILE|TARGETS_DOMAIN|CONTAINS_IMAGE|USES_ACCOUNT|USES_PHONE|USED_TO_RECEIVE|SHARED_CONTACT|MONEY_FLOW*1..3]-(r:ScamReport {status: 'APPROVED'}))
RETURN path, length(path) AS depth
ORDER BY depth
LIMIT 1;
```

Câu truy vấn liệt kê tường minh các kiểu cạnh hợp lệ nhằm loại bỏ `SUBMITS` (cạnh chỉ dùng để truy xuất nguồn gốc) và thu hẹp không gian duyệt trên đồ thị. Vì Cypher không hỗ trợ tham số hóa độ dài đường đi biến thiên, giá trị `3` trong truy vấn được sinh từ tham số `graph_max_hops` khi dựng câu truy vấn ở tầng dịch vụ.

<a id="426-doi-chieu-voi-ma-nguon-va-bao-cao-phan-tich"></a>

#### 4.2.6. Đối chiếu với mã nguồn và báo cáo phân tích

Lược đồ trên kế thừa mười bảy bảng trong tệp `backend/init-db/01-init.sql` và các nhãn đồ thị trong `scripts/seed_data.py`. Để mã nguồn khớp với tài liệu thiết kế và báo cáo phân tích, nhóm thống nhất các điểm hiệu chỉnh sau.

| Vị trí | Hiện trạng | Thiết kế | Căn cứ |
|:---|:---|:---|:---|
| `users.role` | `user, guardian, admin, moderator` | `user, admin` | FR-0.1 chỉ có hai vai trò; người bảo hộ là quan hệ trong `family_guardians` |
| `users` | Chưa có vị trí và thời hạn khóa | Thêm `suspended_until`, `last_lat`, `last_lng`, `community_group` | FR-4.1, FR-5.6 |
| `social_profiles` | Chưa có bảng, dù `scam_reports.entity_type` cho phép `social_profile` | Thêm bảng và khóa ngoại `scam_reports.social_profile_id` | FR-2.3, FR-3.1 |
| `area_alerts` | Chưa có | Thêm bảng | FR-4.1 |
| `lookup_history` | Thiếu kênh và kịch bản | Thêm `channel`, `what_if_text`; bổ sung giá trị `text` cho `entity_type` | FR-2.5, FR-2.8 |
| `disputes` | Lưu số CCCD dạng rõ, chưa có hạn xử lý | Đổi thành `citizen_id_hash`, thêm `deadline_at` | FR-5.3, bảo vệ dữ liệu cá nhân |
| `family_guardians.is_confirmed` | Mặc định `true` | Mặc định `false` cho tới khi người bảo hộ chấp nhận | FR-0.2 |
| `scoring_service.py` | Tâm lý 0.25, cộng đồng 0.20, ảnh 0.15 | Thanh toán 0.25, kịch bản 0.20, ảnh 0.15, đọc từ `system_configs` | Mục 3.3 báo cáo phân tích |
| `seed_data.py` | Nhãn `ImagePhash`, cờ `is_verified`, không có thuộc tính `value` | Nhãn `ImageHash`, `status = 'APPROVED'`, thêm `value` cho mọi nút định danh | Thống nhất với `graph_service.py` |
| `schemas/verification.py` | `PenaltyBreakdown` gồm `psychology_penalty`, `community_penalty` | Đổi thành `payment_penalty`, `script_penalty` theo ý nghĩa S_p, S_s của báo cáo phân tích | Mục 3.3 báo cáo phân tích |
| `API_CONTRACT.md` | `/auth/register` nhận `role` là `user` hoặc `guardian` | Bỏ trường `role`; tài khoản mới luôn là `user`, liên kết bảo hộ qua `/sos/link-guardian` | FR-0.1, FR-0.2 |
| `sos_alerts`, `lookup_history` | Cột `risk_score` | Đổi tên thành `credit_score` để không hiểu nhầm điểm cao là rủi ro cao | FR-3.3 |
| `bank_accounts`, `phone_numbers`, `social_profiles` | `risk_level` 6 mức `UNKNOWN, SAFE, LOW, MEDIUM, HIGH, CRITICAL` | 5 mức `UNKNOWN, SAFE, CAUTION, HIGH_RISK, CRITICAL` | FR-3.5 |
| `banks` | Chưa có mẫu nhận diện số tài khoản | Thêm `account_no_regex` | FR-5.4 |
| `scam_reports`, `disputes` | Chưa theo dõi đồng bộ sang Neo4j | Thêm `sync_status` theo mẫu Outbox | Mục 3.5.1 |
| `image_hashes.phash` | `varchar(64)` | `char(16)` | pHash 64 bit |
| `lookup_history.entity_type` | Thiếu `social_profile` | Bổ sung `social_profile` | FR-2.3 |
| `graph_service.py` | Lọc `status: 'VERIFIED'` | Lọc `status: 'APPROVED'` theo trạng thái của `scam_reports` | Thống nhất hai kho dữ liệu |
| `DATABASE_SCHEMA.md` | Nêu nút `Device`, cạnh `PROTECTS`, `OWNS_DEVICE` | Bỏ khỏi đồ thị; thiết bị và bảo hộ chỉ lưu trên PostgreSQL | Đồ thị chỉ phục vụ truy vết lừa đảo |

<p align="center" id="bang-37"><em>Bảng 37 — Các điểm hiệu chỉnh so với mã nguồn hiện tại.</em></p>

Ngoài việc đối chiếu với mã nguồn, bảng dưới đây tổng hợp ánh xạ giữa tên nhãn nút, kiểu cạnh trong thiết kế đồ thị hiện tại với tên gọi ban đầu trong báo cáo phân tích yêu cầu (Bảng 3 của bản HTML, dòng FR-3.1) để bảo đảm truy vết nhất quán giữa hai tài liệu.

| Báo cáo phân tích (FR-3.1) | Thiết kế | Lý do |
|:---|:---|:---|
| `User` | `User` | Giữ nguyên |
| `Phone` | `PhoneNumber` | Trùng tên bảng `phone_numbers` |
| `BankAccount` | `BankAccount` | Giữ nguyên |
| `ImageHash` | `ImageHash` | Giữ nguyên |
| `Report` | `ScamReport` | Trùng tên bảng `scam_reports`; chỉ nạp báo cáo đã duyệt |
| (chưa có) | `SocialProfile`, `Domain` | Bổ sung để phủ kiểm chứng tài khoản mạng xã hội và đường dẫn của FR-2 |
| `REPORTED_BY` | `SUBMITS` | Đảo chiều thành User → ScamReport; chỉ dùng để truy xuất nguồn gốc, không tham gia truy vấn rủi ro |
| `USED_IN_POST` | `TARGETS_*`, `CONTAINS_IMAGE` | Tách theo loại định danh để ràng buộc đầu-cuối của cạnh rõ ràng |
| `HELD_AT` | Thuộc tính `bank_bin` trên `BankAccount` | Không tạo nút ngân hàng, tránh nối oan các tài khoản chỉ vì mở cùng một ngân hàng |
| `MONEY_FLOW` | `MONEY_FLOW` | Giữ nguyên |
| (chưa có) | `USES_ACCOUNT`, `USES_PHONE`, `USED_TO_RECEIVE`, `SHARED_CONTACT` | Biểu diễn các quan hệ quan sát được giữa định danh, xem mục 4.1.2 |

<p align="center" id="bang-38"><em>Bảng 38 — Ánh xạ nhãn nút và kiểu cạnh Neo4j so với báo cáo phân tích.</em></p>

<a id="43-du-lieu-cho-mo-hinh-ai-va-du-lieu-mau"></a>

### 4.3. Dữ liệu cho mô hình AI và dữ liệu mẫu

Trong các thành phần phân tích của Module B, chỉ bộ phân loại đòn tâm lý sử dụng mô hình học máy cần huấn luyện (bộ phân loại đòn tâm lý trong `NLPService`, FR-2.4). Các bộ phân tích còn lại đều dùng phương pháp xác định hoặc dịch vụ sẵn có nên không cần tập dữ liệu huấn luyện: bóc tách thực thể dùng thư viện `underthesea` kết hợp biểu thức chính quy, giải mã QR theo chuẩn EMVCo bằng `pyzbar`, tính và so khớp pHash bằng `imagehash`, còn sinh kịch bản What-If gọi Gemini 2.5 Flash theo cấu trúc lời nhắc định sẵn.

Bộ phân loại đòn tâm lý được thiết kế theo bài toán phân loại đa nhãn ở mức đoạn văn với lớp đầu ra `sigmoid` gồm 4 nút tương ứng bốn loại đòn tâm lý của FR-2.4. Tập đòn tâm lý phát hiện được xác định bởi `D = {j | p_j ≥ τ_j}`, trong đó ngưỡng `τ_j` được tinh chỉnh riêng cho từng nhãn trên tập kiểm định (validation) bằng cách quét `τ ∈ [0,25; 0,80]` theo bước `0,02` để tối ưu F1 từng nhãn. Điểm phạt kịch bản S_s được tính theo công thức:

$$S_s = \begin{cases} 0 & \text{nếu } D = \varnothing \\ \min\!\left(100,\; \mathrm{round}\!\left(100 \cdot \max_{j \in D} p_j + b \cdot (|D| - 1)\right)\right) & \text{nếu } D \neq \varnothing \end{cases}$$

trong đó `b = script_combo_bonus = 8` là tham số cấu hình kiểu `INT` lưu trong bảng `system_configs`.

Nhãn rủi ro cuối lấy mức cao hơn giữa nhãn suy từ điểm tín nhiệm `CS` và nhãn sàn theo số đòn tâm lý phát hiện được: khi `|D| ≥ 1` thì nhãn tối thiểu là `CAUTION` (`text_floor_one_tactic`), khi `|D| ≥ 2` thì tối thiểu là `HIGH_RISK` (`text_floor_multi_tactic`). Tín hiệu văn bản một mình không bao giờ đẩy nhãn lên `CRITICAL` và không bật cờ SOS. Trình tự xử lý trong `ScoringService` gồm ba bước: (1) tính `CS` theo công thức trong báo cáo phân tích và ánh xạ nhãn theo các ngưỡng 80/50/25; (2) áp quy tắc sàn nhãn theo số đòn tâm lý; (3) áp quy tắc ghi đè đặt `CRITICAL` và bật cờ SOS nếu đồ thị nối tới báo cáo vi phạm trong phạm vi `graph_max_hops` bước. Cờ SOS chỉ bật khi `CS < 25` hoặc ở bước (3). Trên giao diện web, dải cảnh báo liệt kê các đòn tâm lý phát hiện được luôn hiển thị độc lập với nhãn màu rủi ro. Khi triển khai, quy tắc sàn chỉ được bật nếu mô hình được chọn đạt tỉ lệ báo động giả trên nhóm âm tính khó `HN-FPR ≤ 5%` trên tập kiểm thử.

Mô hình chính được chọn trong số các ứng viên Transformer, kèm một mô hình tuyến tính làm đối chứng và dự phòng; tiêu chí chọn, nguồn dữ liệu và quy trình gán nhãn, huấn luyện được trình bày ở Phụ lục A. Bảng dưới đây liệt kê bốn nhãn của bộ phân loại.

| Mã nhãn | Đòn tâm lý (FR-2.4) | Dấu hiệu điển hình |
|:---|:---|:---|
| `URGENCY` | Tạo áp lực thời gian | Hạn chót ngắn, thúc ép xử lý ngay ("chỉ còn hôm nay", "chuyển trong 30 phút", "khóa tài khoản nếu không xác nhận") |
| `DEPOSIT` | Yêu cầu chuyển tiền trước | Đòi tiền cọc, phí hồ sơ, phí kích hoạt, phí rút tiền/giải băng hoặc ứng vốn trước khi xem hàng, ký hợp đồng hay nhận dịch vụ |
| `COMMISSION` | Mồi chài hoa hồng bất thường | Hứa hẹn hoa hồng, lợi nhuận cao bất thường cho công việc hoặc nhiệm vụ đơn giản |
| `AUTHORITY` | Mạo danh cơ quan hoặc tổ chức có thẩm quyền | Xưng cơ quan nhà nước (công an, tòa án, cơ quan thuế) hoặc tổ chức (ngân hàng, ví điện tử, tổng đài viễn thông/vận chuyển, văn phòng luật) |

<p align="center" id="bang-39"><em>Bảng 39 — Nhãn đòn tâm lý của bộ phân loại NLPService.</em></p>

Các nhãn `AUTHORITY` và `DEPOSIT` ở Bảng 39 thể hiện cách hiểu rộng của FR-2.4; bộ dữ liệu lưu thêm hai trường phụ `aux_flags.authority_type` ∈ {STATE, BANK, SERVICE} và `aux_flags.deposit_type` ∈ {DEPOSIT, FEE} để có thể tách lại theo phạm vi hẹp khi cần.

Để kiểm chứng mục tiêu độ chính xác của NFR-2, nhóm dự kiến xây dựng một tập kiểm thử riêng gồm tối thiểu 200 bài đăng và 100 ảnh mã QR được gán nhãn thủ công để đo tỉ lệ bóc tách thực thể và giải mã QR đúng (mục tiêu ≥ 90%), đồng thời chuẩn bị bộ ảnh gồm các cặp ảnh gốc và ảnh biến đổi (cắt xén, nén lại, thay đổi kích thước) để kiểm tra ngưỡng khoảng cách Hamming d ≤ 10.

Về dữ liệu mẫu phục vụ kiểm thử tải và trình diễn, kịch bản `scripts/seed_data.py` dự kiến sinh dữ liệu giả lập cho Neo4j với tối thiểu 1.000 nút nhằm kiểm chứng yêu cầu NFR-1 (truy vấn tối đa ba bước dưới 500 ms). Toàn bộ số điện thoại và số tài khoản trong dữ liệu mẫu đều là giá trị ngẫu nhiên không thuộc người thật, còn mã BIN ngân hàng lấy từ danh mục Napas công khai; trên PostgreSQL, các bảng danh mục `banks`, `incident_categories` và `system_configs` (Bảng 34) được nạp sẵn ngay khi khởi tạo cơ sở dữ liệu.

| Nhãn nút | Số lượng dự kiến |
|:---|:---:|
| `PhoneNumber` | 300 |
| `BankAccount` | 300 |
| `SocialProfile` | 150 |
| `Domain` | 50 |
| `ImageHash` | 100 |
| `ScamReport` | 200 |
| `User` | 50 |
| **Tổng** | **1.150 nút** |

<p align="center" id="bang-40"><em>Bảng 40 — Quy mô dữ liệu mẫu trên Neo4j.</em></p>

---

<a id="phu-luc-a"></a>

## PHỤ LỤC A. KẾ HOẠCH DỮ LIỆU VÀ HUẤN LUYỆN BỘ PHÂN LOẠI ĐÒN TÂM LÝ

Phụ lục này trình bày chi tiết phương án chọn mô hình và kế hoạch dữ liệu cho bộ phân loại đòn tâm lý mô tả ở mục 4.3, phục vụ việc triển khai Module B. Tài liệu chi tiết về dữ liệu, gán nhãn, huấn luyện và đánh giá được lưu riêng trong bộ hồ sơ huấn luyện của nhóm.

Về ứng viên mô hình, nhóm đánh giá bốn phương án: M1 (`TF-IDF word(1–2) + char_wb(3–5)` kết hợp `Calibrated LinearSVC`, thư viện `scikit-learn`) là mô hình đối chứng bắt buộc và đồng thời là mô hình dự phòng vận hành khi mô hình chính lỗi hoặc quá tải (NFR-6); M2 (`vinai/phobert-base-v2`, giấy phép AGPL-3.0) và M3 (`uitnlp/visobert`, giấy phép AGPL-3.0, tác giả ghi chỉ dùng cho nghiên cứu) là hai ứng viên Transformer bắt buộc; M4 (`jhu-clsp/mmBERT-small`, giấy phép MIT) là ứng viên tùy chọn thực nghiệm nếu còn thời gian. Mô hình chính được chọn là ứng viên Transformer đạt kết quả cao nhất thỏa đồng thời ngưỡng nghiệm thu trên tập kiểm thử (`macro-F1 ≥ 0,80`, không nhãn nào `F1 < 0,72`, `HN-FPR ≤ 5%`). Các mô hình Transformer được huấn luyện trên Google Colab (GPU T4). Lưu ý `uitnlp/visobert` dùng được cho phạm vi đồ án môn học; nếu phát triển sản phẩm tiếp sau môn học thì phải thay mô hình khác hoặc xin phép tác giả. Về thiết kế mã nguồn, `NLPService` dùng giao diện chung `TacticClassifier` với hai cài đặt `TransformerTacticClassifier` (chính) và `LinearTacticClassifier` (dự phòng), tương tự cặp `GeminiWhatIf`/`TemplateWhatIf` của `WhatIfGenerator`.

Kế hoạch thu thập, gán nhãn, huấn luyện và đóng gói mô hình được thiết kế như sau:

| Hạng mục | Thiết kế |
|:---|:---|
| Nguồn | (1) Bộ dữ liệu mở tiếng Việt đã kiểm chứng giấy phép: `trannguyenthaituan/vietnamese_sms_dataset` (CC BY 4.0, 2.991 tin nhắn, nhãn gốc nhị phân nên mẫu dương được gán tay đủ 4 nhãn); `undertheseanlp/UTS2017_Bank` (Apache-2.0, 2.471 phản hồi ngân hàng), `5CD-AI/Vietnamese-Ecommerce-Multi-turn-Chat` (Apache-2.0, 1.482 hội thoại mua bán) và `uitnlp/vihsd` (MIT, phải đăng ký truy cập, khoảng 33.000 bình luận, chỉ lấy nhãn CLEAN) làm mẫu an toàn và âm tính khó; (2) bài đăng thuê trọ, tuyển dụng, mua bán công khai và mô tả vụ việc từ báo cáo đã duyệt do nhóm thu thập, ẩn danh trước khi gán nhãn; (3) dữ liệu tiếng Anh dịch sang tiếng Việt, chỉ dùng cho train/val (`is_translated = 1`): `rasheq/scam-shield-sms` (CC BY 4.0, cố định `revision="v1.1.0"`, chỉ lấy 15.150 tin nhắn thật, bỏ 8.922 mẫu do AI sinh) và phần `job_scams` của `difraud/difraud` (MIT). Bộ `Shouninger/ScamBench` (CC BY-NC 4.0) chỉ dùng tham khảo khi xây dựng hướng dẫn gán nhãn. Loại bỏ dữ liệu không rõ giấy phép và bộ Zenodo 23634300 (truy cập hạn chế, dữ liệu do LLM mô phỏng); không dùng tin nhắn cá nhân của người dùng hệ thống (NFR-3) |
| Ẩn danh | Chuẩn hóa bằng 8 token cố định gồm `tok_phone`, `tok_bank_acc`, `tok_money`, `tok_url`, `tok_otp`, `tok_date`, `tok_time`, `tok_number` (ánh xạ từ các thẻ `[PHONE]`, `[BANK_ACC]`, `[MONEY]`, `[NUMBER]`, `[TIME]`, `[DATE]` và các dãy số khác không thuộc nhóm trên); tên người không dùng token riêng mà thay bằng đại từ trung tính "bạn" |
| Quy mô dự kiến | 8.000–9.000 mẫu; sàn mẫu dương từng nhãn gồm `URGENCY` ≥ 900, `DEPOSIT` ≥ 500, `COMMISSION` ≥ 600, `AUTHORITY` ≥ 700; tỉ lệ có đòn : an toàn khoảng 1:2 đến 1:3, bao gồm tầng âm tính khó |
| Gán nhãn | Pilot 100 mẫu bởi cả 4 thành viên; gán kép mù trên tập Gold ≥ 400 mẫu và xử lý bất đồng bằng trọng tài; mục tiêu đồng thuận Cohen's κ ≥ 0,75 từng nhãn; ghi trường `is_translated` (0/1) cùng `aux_flags.authority_type` và `aux_flags.deposit_type` |
| Chia tập | 70/15/15 theo `split_group_id`, khử trùng lặp gần đúng với ngưỡng Jaccard ≥ 0,85; tập kiểm thử chỉ gồm dữ liệu tiếng Việt thật (luôn loại mẫu `is_translated = 1`), tối thiểu 300 bài đăng thật thuộc miền thuê trọ/tuyển dụng/mua bán và tối thiểu 100 mẫu dương `DEPOSIT` |
| Đánh giá | Ngưỡng nghiệm thu trên tập kiểm thử: `macro-F1` ≥ 0,80, không nhãn nào < 0,72 và `HN-FPR` ≤ 5%; báo cáo F1 theo `domain_scenario` ngoài `macro-F1` chung; stress-test với nhóm không dấu, teencode, biến đổi ký tự và nhóm paraphrase do nhóm tự viết; đo độ trễ p95 |
| Lưu mô hình | Artifact đóng gói tại `backend/models/nlp-tactics-v<n>/` gồm trọng số mô hình và `thresholds.json`; `model_version` dạng trung tính `nlp-tactics-v<n>` được ghi vào `penalty_breakdown` của mỗi lượt kiểm chứng để truy vết |

<p align="center" id="bang-41"><em>Bảng 41 — Kế hoạch dữ liệu, huấn luyện và đánh giá bộ phân loại đòn tâm lý.</em></p>
