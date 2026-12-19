import math
import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple


class VietnameseScamMLClassifier:

    CATEGORY_METADATA: Dict[str, Tuple[str, float, List[str]]] = {
        "PHISHING_BIOMETRIC": (
            "Giả mạo ngân hàng / Cập nhật sinh trắc học & chiếm đoạt OTP",
            78.0,
            [
                "Bước 1: Đối tượng gửi tin nhắn giả danh ngân hàng hoặc VNeID báo tài khoản sắp bị khóa do thiếu sinh trắc học.",
                "Bước 2: Dẫn dụ nạn nhân truy cập cổng giả mạo hoặc cài tệp APK, yêu cầu nhập mật khẩu và mã OTP.",
                "Bước 3: Chiếm quyền điều khiển ứng dụng ngân hàng và rút sạch số dư trong vài phút.",
            ],
        ),
        "LOAN_DISBURSEMENT_SCAM": (
            "Lừa đảo phí bảo lãnh / Giải ngân khoản vay trực tuyến",
            76.0,
            [
                "Bước 1: Quảng cáo vay tín chấp lãi suất thấp, duyệt hồ sơ online nhanh chỉ cần CCCD.",
                "Bước 2: Thông báo hồ sơ đã duyệt nhưng bị treo do sai số tài khoản hoặc cần nộp khoản bảo lãnh kích hoạt ví.",
                "Bước 3: Ép đóng liên tiếp các khoản phí bảo hiểm, phí mở băng rồi chặn liên lạc, không giải ngân.",
            ],
        ),
        "TASK_COMMISSION_SCAM": (
            "Lừa đảo nhiệm vụ trải nghiệm / Thưởng chiết khấu đơn hàng",
            78.0,
            [
                "Bước 1: Mời tham gia đánh giá sản phẩm, nghe nhạc hoặc bình chọn tại nhà để nhận chiết khấu nhanh.",
                "Bước 2: Yêu cầu tự bỏ vốn thanh toán các gói combo giá trị cao để nhận hoàn gốc kèm thưởng.",
                "Bước 3: Báo lỗi hệ thống hoặc sai nội dung để ép nạp thêm tiền cứu vốn rồi khóa nhóm.",
            ],
        ),
        "AUTHORITY_THREAT_SCAM": (
            "Giả mạo cơ quan chức năng / Đe dọa điều tra tài sản",
            85.0,
            [
                "Bước 1: Gọi điện hoặc nhắn tin tự xưng cán bộ điều tra, thuế, tòa án thông báo hồ sơ vi phạm nghiêm trọng.",
                "Bước 2: Yêu cầu giữ bí mật tuyệt đối, làm việc qua video call riêng và kê khai toàn bộ sổ tiết kiệm.",
                "Bước 3: Dụ chuyển tiền sang tài khoản kiểm tra nguồn tiền hoặc đọc mã OTP để chiếm đoạt.",
            ],
        ),
        "RELATIVE_EMERGENCY_SCAM": (
            "Mạo danh người thân / Mượn tiền khẩn cấp",
            75.0,
            [
                "Bước 1: Chiếm tài khoản mạng xã hội hoặc dùng số lạ mạo danh con cháu, bạn bè đang gặp sự cố bất ngờ.",
                "Bước 2: Viện lý do mất ví, hỏng máy hoặc đang ở bệnh viện để nhờ bắn gấp một khoản tiền sang tài khoản người khác.",
                "Bước 3: Hối thúc chuyển ngay không cho gọi điện xác nhận rồi biến mất ngay sau khi nhận tiền.",
            ],
        ),
        "DEPOSIT_ADVANCE_SCAM": (
            "Lừa tiền giữ chỗ / Thanh toán cọc hàng giá rẻ",
            74.0,
            [
                "Bước 1: Đăng bán vé, phòng trọ, tour du lịch hoặc hàng thanh lý giá thấp hơn thị trường.",
                "Bước 2: Tạo áp lực có người sắp chốt để yêu cầu gửi tiền giữ suất trước khi xem trực tiếp.",
                "Bước 3: Thu tiền giữ chỗ, viện cớ phát sinh phụ phí rồi xóa tài khoản liên lạc.",
            ],
        ),
        "INVESTMENT_CRYPTO_RECOVERY": (
            "Sàn đầu tư tài chính ảo / Giả mạo thu hồi vốn bị lừa",
            82.0,
            [
                "Bước 1: Mời tham gia nhóm chuyên gia chứng khoán, ngoại hối, tiền số cam kết lãi ngày hoặc quảng cáo dịch vụ lấy lại tiền bị treo.",
                "Bước 2: Cho rút lãi nhỏ ban đầu trên sàn giả, hoặc gửi ảnh lệnh hoàn tiền đã sẵn sàng trên hệ thống.",
                "Bước 3: Ép nộp thuế thu nhập, phí đối ứng hoặc phí nâng cấp VIP để mở cổng rút tiền rồi khóa tài khoản.",
            ],
        ),
        "ROMANCE_CUSTOMS_GIFT": (
            "Lừa đảo tình cảm xuyên biên giới / Phí hải quan nhận quà",
            79.0,
            [
                "Bước 1: Kết bạn làm quen qua mạng xã hội dưới vỏ bọc kỹ sư, quân nhân, Việt kiều và hứa gửi thùng quà, ngoại tệ giá trị lớn.",
                "Bước 2: Giả danh nhân viên sân bay, hải quan hoặc công ty vận chuyển quốc tế thông báo kiện hàng bị tạm giữ.",
                "Bước 3: Yêu cầu chuyển liên tiếp phí thông quan, phí chống rửa tiền vào tài khoản cá nhân để nhận bưu kiện không có thật.",
            ],
        ),
        "MALWARE_APK_REMOTE_CONTROL": (
            "Dụ cài ứng dụng APK giả mạo / Chiếm quyền điều khiển thiết bị",
            88.0,
            [
                "Bước 1: Giả danh cán bộ thuế, bảo hiểm xã hội, điện lực hoặc công an hướng dẫn cập nhật hồ sơ trực tuyến.",
                "Bước 2: Gửi tệp cài đặt .apk ngoài kho ứng dụng chính thức và hướng dẫn bật quyền Trợ năng (Accessibility).",
                "Bước 3: Mã độc đọc trộm tin nhắn OTP, tự động điều khiển màn hình điện thoại từ xa để chuyển hết tiền trong tài khoản.",
            ],
        ),
        "SHIPPER_SUBSCRIPTION_REFUND": (
            "Giả danh giao hàng / Lừa hủy gói hội viên tự động trừ tiền",
            77.0,
            [
                "Bước 1: Gọi báo đã để hàng ở cổng, xin chuyển khoản vài chục nghìn tiền ship rồi lập tức gọi lại báo gửi nhầm số tài khoản đăng ký hội viên.",
                "Bước 2: Hù dọa tài khoản sẽ tự động bị trừ 3–5 triệu đồng mỗi tháng nếu không bấm đường dẫn hủy gói ngay.",
                "Bước 3: Dẫn vào trang giả mạo chăm sóc khách hàng, dụ nhập thông tin ngân hàng và mã OTP để chiếm đoạt tiền.",
            ],
        ),
    }

    TRAINING_CORPUS: Tuple[Tuple[str, str], ...] = (
        ("PHISHING_BIOMETRIC", "quý khách chưa đồng bộ sinh trắc học tài khoản ngân hàng vui lòng truy cập cổng hỗ trợ xác thực ngay để tránh khóa thẻ"),
        ("PHISHING_BIOMETRIC", "thông báo tài khoản ngân hàng của bạn bị tạm ngừng giao dịch hãy bấm đường dẫn cập nhật khuôn mặt và nhập mã otp"),
        ("PHISHING_BIOMETRIC", "hệ thống phát hiện đăng nhập lạ đề nghị quý khách xác minh thẻ tín dụng và cung cấp mã bảo mật otp ngay"),
        ("PHISHING_BIOMETRIC", "cảnh báo điểm tín dụng hết hạn vui lòng đăng nhập liên kết nâng hạn mức thẻ và xác nhận mã otp sáu số"),
        ("PHISHING_BIOMETRIC", "ứng dụng định danh điện tử yêu cầu cài đặt tệp apk hỗ trợ đồng bộ dữ liệu căn cước và liên kết tài khoản ngân hàng"),
        ("PHISHING_BIOMETRIC", "ngân hàng thông báo hoàn phí thường niên quý khách điền số thẻ ngày hết hạn mã cvv và mã xác thực để nhận tiền"),
        ("PHISHING_BIOMETRIC", "tai khoan cua quy khach sap bi tam khoa do chua xac thuc sinh trac hoc truy cap link ho tro va nhap otp"),
        ("PHISHING_BIOMETRIC", "vui lòng quét mã hoặc mở cổng xác thực bảo mật ngân hàng số để mở khóa chức năng chuyển tiền trực tuyến"),
        ("LOAN_DISBURSEMENT_SCAM", "hồ sơ vay tín chấp của anh chị đã được phê duyệt vui lòng nộp khoản bảo lãnh kích hoạt ví để giải ngân trong chiều nay"),
        ("LOAN_DISBURSEMENT_SCAM", "khoản vay năm mươi triệu bị đóng băng do nhập sai số tài khoản thụ hưởng cần chuyển mười phần trăm để mở khóa giải ngân"),
        ("LOAN_DISBURSEMENT_SCAM", "công ty tài chính thông báo giải ngân hạn mức ưu đãi yêu cầu khách hàng chứng minh năng lực tài chính trước khi nhận tiền"),
        ("LOAN_DISBURSEMENT_SCAM", "anh chị gửi khoản đối ứng bảo hiểm khoản vay vào tài khoản kế toán hệ thống sẽ hoàn trả cùng tiền vay sau năm phút"),
        ("LOAN_DISBURSEMENT_SCAM", "hồ sơ tín dụng thiếu điểm lưu chuyển dòng tiền cần nạp tạm ba triệu vào ví điện tử để kích hoạt lệnh chi trả"),
        ("LOAN_DISBURSEMENT_SCAM", "ho so vay online da duyet nhung bi treo lenh rút tien yeu cau nop khoan bao lanh mo bang tai khoan"),
        ("TASK_COMMISSION_SCAM", "bên em thưởng chiết khấu mười lăm phần trăm cho thành viên mới tham gia trải nghiệm đánh giá sản phẩm trên sàn tại nhà"),
        ("TASK_COMMISSION_SCAM", "mời bạn tham gia nhóm nghe nhạc bình chọn ca sĩ nhận thưởng mỗi lượt hoàn vốn kèm chiết khấu trong ba phút"),
        ("TASK_COMMISSION_SCAM", "tuyển người làm tại nhà chốt đơn tương tác gian hàng nhận thưởng theo ca thanh toán vốn đơn trải nghiệm hoàn lại ngay"),
        ("TASK_COMMISSION_SCAM", "chúc mừng bạn trúng quà tri ân hãy tham gia nhóm telegram làm ba lượt tương tác đầu tiên để mở suất nhận thưởng lớn"),
        ("TASK_COMMISSION_SCAM", "gói tương tác vip còn thiếu một lượt ghép đơn bạn bù thêm bốn triệu để tất toán toàn bộ gốc và tiền thưởng về ví"),
        ("TASK_COMMISSION_SCAM", "ben minh tuyen thanh vien danh gia san pham tai nha ung von thanh toan ho nhan chiet khau cao moi ngay"),
        ("AUTHORITY_THREAT_SCAM", "thông báo hồ sơ căn cước của ông bà có liên đới chuyên án buôn lậu yêu cầu giữ bí mật và kê khai toàn bộ sổ tiết kiệm"),
        ("AUTHORITY_THREAT_SCAM", "đề nghị công dân vào phòng kín kết nối video làm việc riêng với điều tra viên và chuyển số dư sang tài khoản giám định"),
        ("AUTHORITY_THREAT_SCAM", "cục cảnh sát thông báo phương tiện có biên lai phạt nguội quá hạn bấm phím chín và cung cấp thông tin tài khoản để nộp phạt"),
        ("AUTHORITY_THREAT_SCAM", "cơ quan thuế yêu cầu hộ kinh doanh tải ứng dụng kê khai hoàn thuế qua đường dẫn riêng nếu không sẽ cưỡng chế mã số thuế"),
        ("AUTHORITY_THREAT_SCAM", "điện lực thông báo hợp đồng điện đứng tên bạn nợ cước bất thường sẽ ngừng cấp điện sau hai giờ hãy kết bạn zalo cán bộ xử lý"),
        ("AUTHORITY_THREAT_SCAM", "yeu cau giu bi mat tuyet doi khong bao cho nguoi nha va chuyen toan bo tien tiet kiem de kiem tra nguon goc"),
        ("RELATIVE_EMERGENCY_SCAM", "cô ơi cháu đánh rơi ví ở phòng khám chưa gọi bố mẹ được cô bắn tạm giúp cháu hai triệu viện phí vào số tài khoản bạn cháu"),
        ("RELATIVE_EMERGENCY_SCAM", "mẹ ơi điện thoại con bị vỡ màn hình đang mượn máy bạn nhắn mẹ bắn gấp năm triệu vào tài khoản này cho con lo việc"),
        ("RELATIVE_EMERGENCY_SCAM", "bạn ơi mình đang kẹt ở sân bay mà app ngân hàng bị lỗi hạn mức bạn chuyển hộ mình ba triệu vào số tài khoản này tối mình trả"),
        ("RELATIVE_EMERGENCY_SCAM", "anh đang nằm trạm cấp cứu do va chạm xe chưa tiện nghe máy em chuyển gấp tiền thuốc vào tài khoản y tá giúp anh nhé"),
        ("RELATIVE_EMERGENCY_SCAM", "dì ơi con đang bị giữ xe ngoài chốt mà hết pin máy chính dì chuyển giúp con một triệu rưỡi qua tài khoản anh bạn đi cùng"),
        ("RELATIVE_EMERGENCY_SCAM", "co oi chau bi tai nan o benh vien chua lien lac duoc gia dinh nho co chuyen giup tien vien phi gap"),
        ("DEPOSIT_ADVANCE_SCAM", "phòng full nội thất trung tâm giá rẻ đang có ba bạn hẹn qua xem em gửi trước năm trăm nghìn giữ suất kẻo anh khóa cửa"),
        ("DEPOSIT_ADVANCE_SCAM", "vé concert hạng vip nhượng lại nửa giá nhiều người hỏi lắm bạn bắn tạm một nửa giữ vé rồi chiều gặp nhận mã qr"),
        ("DEPOSIT_ADVANCE_SCAM", "thanh lý điện thoại chính hãng còn bảo hành giá bốn triệu ai chuyển giữ máy trước mình ship hỏa tốc không nhận ship cod"),
        ("DEPOSIT_ADVANCE_SCAM", "khách sạn ven biển dịp lễ chỉ còn đúng một phòng cuối anh chị chuyển giữ phòng năm mươi phần trăm qua tài khoản cá nhân quản lý"),
        ("DEPOSIT_ADVANCE_SCAM", "em giao nhầm gói hàng đăng ký thẻ hội viên shipper mỗi tháng tự trừ ba triệu rưỡi chị nhắn trang hỗ trợ gửi hóa đơn hủy gấp"),
        ("DEPOSIT_ADVANCE_SCAM", "nhieu khach dang hoi thue phong gia re em chuyen giu suat truoc nam tram nghin khong la nguoi khac chot mat"),
        ("DEPOSIT_ADVANCE_SCAM", "trang mạng xã hội gắn tích xanh giả mạo khách sạn resort lữ hành quảng cáo combo nghỉ dưỡng giá rẻ yêu cầu chuyển cọc giữ phòng"),
        ("DEPOSIT_ADVANCE_SCAM", "đặt tiệc nhà hàng số lượng lớn nhờ mua hộ rượu vang sâm cao cấp từ nhà cung cấp chỉ định yêu cầu chuyển tiền cọc trước"),
        ("TASK_COMMISSION_SCAM", "mời ứng trước tiền thanh toán hộ đơn hàng cho công ty cam kết hoàn tiền gốc kèm hoa hồng từ mười đến hai mươi phần trăm"),
        ("TASK_COMMISSION_SCAM", "đầu tư mở gian hàng bán sản phẩm hưởng chênh lệch nạp tiền mua đơn hàng ảo rồi đóng thêm phí giải ngân hoàn vốn"),
        ("TASK_COMMISSION_SCAM", "tuyển nhân viên gia công lắp ráp bút bi xâu vòng hạt tại nhà thu tiền cọc nguyên vật liệu rồi từ chối nghiệm thu"),
        ("AUTHORITY_THREAT_SCAM", "bạn đang sử dụng điện cao bất thường chúng tôi sẽ cắt điện trong thời gian tới vui lòng bấm phím liên hệ tổng đài viên"),
        ("AUTHORITY_THREAT_SCAM", "tự xưng cán bộ công an thông báo căn cước công dân liên quan đường dây rửa tiền yêu cầu chuyển tiền vào tài khoản tạm giữ xác minh"),
        ("INVESTMENT_CRYPTO_RECOVERY", "tham gia nhóm chuyên gia đọc lệnh chứng khoán ngoại hối cam kết lợi nhuận mười phần trăm mỗi ngày bảo toàn vốn gốc một trăm phần trăm"),
        ("INVESTMENT_CRYPTO_RECOVERY", "tài khoản sàn đầu tư tiền số của anh chị đã thắng lớn vui lòng nộp mười lăm phần trăm thuế thu nhập cá nhân để mở cổng rút tiền về ngân hàng"),
        ("INVESTMENT_CRYPTO_RECOVERY", "văn phòng luật sư cục an ninh mạng hỗ trợ thu hồi tiền bị lừa đảo treo trên hệ thống chỉ cần đóng phí kích hoạt hồ sơ hoàn vốn"),
        ("INVESTMENT_CRYPTO_RECOVERY", "sàn vàng quốc tế báo tài khoản bị khóa băng thông do rút vượt hạn mức cần nạp khoản ký quỹ xác thực chính chủ để giải tỏa"),
        ("ROMANCE_CUSTOMS_GIFT", "anh đã gửi kiện quà trang sức và ngoại tệ từ nước ngoài về sân bay nội bài em liên hệ nhân viên hải quan nộp phí thông quan để nhận hàng"),
        ("ROMANCE_CUSTOMS_GIFT", "công ty vận chuyển quốc tế thông báo bưu kiện từ mỹ gửi về cho quý khách phát hiện lượng lớn đô la cần đóng phí phạt chống rửa tiền"),
        ("ROMANCE_CUSTOMS_GIFT", "chi cục hải quan cửa khẩu tạm giữ thùng quà biếu giá trị cao yêu cầu người nhận chuyển khoản lệ phí kiểm dịch và thuế nhập khẩu"),
        ("MALWARE_APK_REMOTE_CONTROL", "cán bộ bảo hiểm xã hội hướng dẫn anh chị mở trình duyệt tải tệp chấm apk cổng dịch vụ và bật quyền trợ năng để đồng bộ quá trình đóng"),
        ("MALWARE_APK_REMOTE_CONTROL", "vui lòng gỡ bản trên cửa hàng và cài đặt ứng dụng thuế điện tử qua tệp cài đặt riêng đồng thời bật chia sẻ màn hình để kỹ thuật viên hỗ trợ"),
        ("MALWARE_APK_REMOTE_CONTROL", "cài phần mềm định danh mức hai từ đường dẫn ngoài cấp toàn bộ quyền điều khiển màn hình và nhìn thẳng camera quét khuôn mặt"),
        ("SHIPPER_SUBSCRIPTION_REFUND", "chị ơi em gửi nhầm số tài khoản đăng ký thẻ thành viên shipper nếu không bấm link nhắn trung tâm hủy ngay mỗi tháng hệ thống tự trừ ba triệu rưỡi"),
        ("SHIPPER_SUBSCRIPTION_REFUND", "bưu tá giao hàng thông báo kích hoạt nhầm gói bảo hiểm vận chuyển tự động khấu trừ hàng tháng yêu cầu vào trang hỗ trợ nhập mã xác nhận hủy"),
        ("CLEAN", "công ty chứng khoán thông báo lịch nghỉ giao dịch dịp lễ quốc khánh khách hàng lưu ý quản lý danh mục trên ứng dụng chính thức"),
        ("CLEAN", "bưu cục thông báo bưu phẩm quốc tế của quý khách đang làm thủ tục thông quan tra cứu trạng thái trên cổng thông tin bưu điện việt nam"),
        ("CLEAN", "chỉ tải ứng dụng ngân hàng và dịch vụ công trực tiếp từ kho ứng dụng google play hoặc app store tuyệt đối không cài tệp apk lạ"),
        ("CLEAN", "đơn hàng của bạn đã được bàn giao cho bưu tá vui lòng chuẩn bị tiền mặt khi nhận hàng tại sảnh chung cư"),
        ("CLEAN", "ngân hàng thông báo lịch bảo trì hệ thống định kỳ từ không giờ đến hai giờ sáng chủ nhật không yêu cầu khách hàng cung cấp thông tin"),
        ("CLEAN", "phòng đào tạo trường đại học thông báo lịch thi cuối kỳ học kỳ một sinh viên xem phòng thi trên cổng thông tin chính thức"),
        ("CLEAN", "hẹn anh chị sáng mai chín giờ ghé xem căn hộ trực tiếp nếu đồng ý mới ra văn phòng công chứng ký hợp đồng thuê nhà"),
        ("CLEAN", "công ty gửi thư mời phỏng vấn vị trí lập trình viên tại văn phòng quận một ứng viên không phải nộp bất kỳ khoản lệ phí nào"),
        ("CLEAN", "cảm ơn quý khách đã mua sắm hóa đơn điện tử đã được gửi qua địa chỉ thư điện tử đăng ký của quý khách"),
        ("CLEAN", "nhắc lịch họp nhóm đồ án tối nay tám giờ trên google meet mọi người chuẩn bị slide phần kiểm thử hệ thống"),
        ("CLEAN", "bệnh viện thông báo kết quả khám sức khỏe định kỳ quý khách mang căn cước công dân đến quầy tiếp nhận tầng một để nhận hồ sơ"),
        ("CLEAN", "tổng đài chăm sóc khách hàng xác nhận yêu cầu đổi lịch giao hàng sang chiều thứ sáu đơn hàng đã được thanh toán trước trên ứng dụng"),
        ("CLEAN", "thông báo thu tiền điện tháng mười hai quý khách thanh toán trực tiếp trên ứng dụng ngân hàng hoặc ví điện tử chính thức"),
        ("CLEAN", "mẹ nấu cơm tối rồi nhé chiều đi học về nhớ ghé siêu thị mua giúp mẹ chai dầu ăn với bó rau cải"),
        ("CLEAN", "bản cập nhật phần mềm mới đã sẵn sàng giúp cải thiện thời lượng pin và độ ổn định kết nối mạng không dây"),
        ("CLEAN", "lịch cắt nước tạm thời để sửa chữa đường ống cấp nước khu vực phường bốn từ chín giờ đến mười bốn giờ ngày mai"),
        ("CLEAN", "biên bản bàn giao thiết bị văn phòng gồm một máy tính xách tay và một màn hình đã kiểm tra hoạt động bình thường"),
        ("CLEAN", "chúc mừng sinh nhật bạn chúc tuổi mới nhiều sức khỏe học tốt và đạt kết quả cao trong kỳ bảo vệ đồ án sắp tới"),
        ("CLEAN", "cửa hàng sách xác nhận đơn đặt trước tiểu thuyết mới sách sẽ có mặt tại quầy vào tuần sau mời bạn ghé nhận"),
        ("CLEAN", "khuyến cáo an toàn bảo mật tuyệt đối không cung cấp mật khẩu hay mã otp cho bất kỳ ai kể cả nhân viên ngân hàng"),
        ("CLEAN", "thư viện thông báo hạn trả sách mượn là ngày hai mươi lăm tháng mười hai sinh viên có thể gia hạn trên trang web trường"),
    )

    _trained: bool = False
    _idf: Dict[str, float] = {}
    _class_priors: Dict[str, float] = {}
    _class_log_probs: Dict[str, Dict[str, float]] = {}
    _class_default_log_prob: Dict[str, float] = {}
    _binary_log_probs: Dict[str, Dict[str, float]] = {}
    _binary_default_log_prob: Dict[str, float] = {}

    @staticmethod
    def _strip_accents(text: str) -> str:
        decomposed = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
        return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")

    SEMANTIC_CONCEPTS: Tuple[Tuple[str, re.Pattern], ...] = (
        (
            "sem:secret_harvest",
            re.compile(
                r"\b(?:mã\s*otp|smart\s*otp|mã\s*cvv|mã\s*pin|mật\s*khẩu|nhập\s*otp|cung\s*cấp\s*mã)\b",
                re.IGNORECASE,
            ),
        ),
        (
            "sem:device_sideload",
            re.compile(
                r"(?:\.apk\b|tệp\s*apk|chấm\s*apk|quyền\s*trợ\s*năng|accessibility|chia\s*sẻ\s*màn\s*hình|điều\s*khiển\s*màn\s*hình)",
                re.IGNORECASE,
            ),
        ),
        (
            "sem:isolation_secrecy",
            re.compile(
                r"(?:giữ\s*bí\s*mật|phòng\s*kín|không\s*(?:được\s*)?(?:tiết\s*lộ|báo|kể)[^.!?;]{0,25}(?:ai|người\s*nhà|gia\s*đình))",
                re.IGNORECASE,
            ),
        ),
        (
            "sem:advance_fee_gate",
            re.compile(
                r"(?:phí\s*(?:bảo\s*lãnh|mở\s*băng|giải\s*ngân|thông\s*quan|hải\s*quan|kích\s*hoạt|xác\s*minh|rút\s*tiền)"
                r"|khoản\s*(?:bảo\s*lãnh|đối\s*ứng|ký\s*quỹ)|nộp\s*thuế[^.!?;]{0,30}rút\s*tiền)",
                re.IGNORECASE,
            ),
        ),
        (
            "sem:cutoff_or_deduct_threat",
            re.compile(
                r"(?:tự\s*(?:động\s*)?(?:trừ|khấu\s*trừ)[^.!?;]{0,35}mỗi\s*tháng|khóa\s*(?:thẻ|tài\s*khoản|sim\s*hai\s*chiều)"
                r"|cắt\s*điện|ngừng\s*cấp\s*điện|cưỡng\s*chế\s*(?:thuế|mã\s*số\s*thuế)|phong\s*tỏa\s*tài\s*(?:khoản|sản))",
                re.IGNORECASE,
            ),
        ),
        (
            "sem:unrealistic_yield_or_recovery",
            re.compile(
                r"(?:cam\s*kết\s*(?:lợi\s*nhuận|lãi|bảo\s*toàn\s*vốn)|hoàn\s*(?:tiền\s*|vốn\s*)?(?:cả\s*)?gốc\s*(?:lẫn|kèm)"
                r"|(?:thu\s*hồi|lấy\s*lại)\s*(?:tiền|vốn)\s*bị\s*(?:lừa|treo|chiếm\s*đoạt))",
                re.IGNORECASE,
            ),
        ),
        (
            "sem:security_education_guard",
            re.compile(
                r"(?:tuyệt\s*đối\s*không\s*(?:cung\s*cấp|cài|bấm|chuyển)|không\s*yêu\s*cầu\s*khách\s*hàng\s*cung\s*cấp)",
                re.IGNORECASE,
            ),
        ),
    )

    @classmethod
    def _extract_features(cls, text: str) -> Dict[str, float]:
        cleaned = re.sub(r"https?://\S+|www\.\S+", " __url__ ", text.lower())
        cleaned = re.sub(r"\b\d{6,19}\b", " __num__ ", cleaned)
        words = re.findall(r"[a-zA-ZÀ-ỹ0-9_]{2,}", cleaned)
        ascii_words = [cls._strip_accents(w) for w in words]

        counts: Dict[str, float] = {}
        for w in words:
            key = f"w:{w}"
            counts[key] = counts.get(key, 0.0) + 1.0
        for i in range(len(words) - 1):
            bg = f"b:{words[i]}_{words[i + 1]}"
            counts[bg] = counts.get(bg, 0.0) + 1.3
        for aw in ascii_words:
            if aw:
                key = f"aw:{aw}"
                counts[key] = counts.get(key, 0.0) + 0.7
        for i in range(len(ascii_words) - 1):
            abg = f"ab:{ascii_words[i]}_{ascii_words[i + 1]}"
            counts[abg] = counts.get(abg, 0.0) + 1.0
        for concept_key, pattern in cls.SEMANTIC_CONCEPTS:
            if pattern.search(text):
                counts[concept_key] = 2.4
        return counts

    @classmethod
    def ensure_trained(cls) -> None:
        if cls._trained:
            return
        n_docs = len(cls.TRAINING_CORPUS)
        doc_freq: Dict[str, int] = {}
        parsed_docs: List[Tuple[str, Dict[str, float]]] = []
        class_doc_counts: Dict[str, int] = {}

        for label, sample_text in cls.TRAINING_CORPUS:
            feats = cls._extract_features(sample_text)
            parsed_docs.append((label, feats))
            class_doc_counts[label] = class_doc_counts.get(label, 0) + 1
            for feat in feats:
                doc_freq[feat] = doc_freq.get(feat, 0) + 1

        cls._idf = {
            feat: math.log((1.0 + n_docs) / (1.0 + df)) + 1.0
            for feat, df in doc_freq.items()
        }
        vocab_size = max(1, len(cls._idf))
        class_feature_totals: Dict[str, Dict[str, float]] = {c: {} for c in class_doc_counts}
        class_weight_sums: Dict[str, float] = {c: 0.0 for c in class_doc_counts}
        binary_totals: Dict[str, Dict[str, float]] = {"SCAM": {}, "CLEAN": {}}
        binary_sums: Dict[str, float] = {"SCAM": 0.0, "CLEAN": 0.0}

        for label, feats in parsed_docs:
            tfidf: Dict[str, float] = {}
            norm_sq = 0.0
            for feat, tf in feats.items():
                val = (1.0 + math.log(tf)) * cls._idf[feat]
                tfidf[feat] = val
                norm_sq += val * val
            norm = math.sqrt(norm_sq) or 1.0
            bucket = class_feature_totals[label]
            b_key = "CLEAN" if label == "CLEAN" else "SCAM"
            b_bucket = binary_totals[b_key]
            for feat, val in tfidf.items():
                scaled = val / norm
                bucket[feat] = bucket.get(feat, 0.0) + scaled
                class_weight_sums[label] += scaled
                b_bucket[feat] = b_bucket.get(feat, 0.0) + scaled
                binary_sums[b_key] += scaled

        alpha = 0.35
        total_classes = len(class_doc_counts)
        cls._class_priors = {
            c: math.log((cnt + 1.0) / (n_docs + total_classes))
            for c, cnt in class_doc_counts.items()
        }
        cls._class_log_probs = {}
        cls._class_default_log_prob = {}
        for c, bucket in class_feature_totals.items():
            denom = class_weight_sums[c] + alpha * vocab_size
            cls._class_default_log_prob[c] = math.log(alpha / denom)
            cls._class_log_probs[c] = {
                feat: math.log((w + alpha) / denom)
                for feat, w in bucket.items()
            }
        cls._binary_log_probs = {}
        cls._binary_default_log_prob = {}
        for b_key, b_bucket in binary_totals.items():
            denom = binary_sums[b_key] + alpha * vocab_size
            cls._binary_default_log_prob[b_key] = math.log(alpha / denom)
            cls._binary_log_probs[b_key] = {
                feat: math.log((w + alpha) / denom)
                for feat, w in b_bucket.items()
            }
        cls._trained = True

    @classmethod
    def predict(cls, text: str) -> Dict[str, Any]:
        if not text or not isinstance(text, str) or len(text.strip()) < 12:
            return {
                "is_scam": False,
                "scam_probability": 0.0,
                "predicted_category": "CLEAN",
                "label_name": None,
                "penalty": 0.0,
                "what_if_scenarios": [],
            }
        cls.ensure_trained()
        feats = cls._extract_features(text)
        known_feats = {f: v for f, v in feats.items() if f in cls._idf}
        if len(known_feats) < 3:
            return {
                "is_scam": False,
                "scam_probability": 0.0,
                "predicted_category": "CLEAN",
                "label_name": None,
                "penalty": 0.0,
                "what_if_scenarios": [],
            }

        tfidf: Dict[str, float] = {}
        norm_sq = 0.0
        for feat, tf in known_feats.items():
            val = (1.0 + math.log(tf)) * cls._idf[feat]
            tfidf[feat] = val
            norm_sq += val * val
        norm = math.sqrt(norm_sq) or 1.0

        temperature = 5.5
        bin_scores: Dict[str, float] = {"SCAM": 0.0, "CLEAN": 0.0}
        for b_key in ("SCAM", "CLEAN"):
            b_probs = cls._binary_log_probs[b_key]
            b_def = cls._binary_default_log_prob[b_key]
            for feat, val in tfidf.items():
                bin_scores[b_key] += temperature * (val / norm) * b_probs.get(feat, b_def)
        diff = max(-30.0, min(30.0, bin_scores["SCAM"] - bin_scores["CLEAN"]))
        scam_prob = round(1.0 / (1.0 + math.exp(-diff)), 4)

        log_scores: Dict[str, float] = {}
        for c, prior in cls._class_priors.items():
            if c == "CLEAN":
                continue
            c_probs = cls._class_log_probs[c]
            c_def = cls._class_default_log_prob[c]
            score = prior
            for feat, val in tfidf.items():
                score += temperature * (val / norm) * c_probs.get(feat, c_def)
            log_scores[c] = score

        top_scam_cat = max(log_scores, key=log_scores.get) if log_scores else "CLEAN"
        is_scam = scam_prob >= 0.65
        if not is_scam:
            return {
                "is_scam": False,
                "scam_probability": scam_prob,
                "predicted_category": "CLEAN",
                "label_name": None,
                "penalty": 0.0,
                "what_if_scenarios": [],
            }

        label_name, base_penalty, scenarios = cls.CATEGORY_METADATA[top_scam_cat]
        scaled_penalty = round(min(92.0, base_penalty * (0.75 + 0.30 * scam_prob)), 1)
        return {
            "is_scam": True,
            "scam_probability": scam_prob,
            "predicted_category": top_scam_cat,
            "label_name": label_name,
            "penalty": scaled_penalty,
            "what_if_scenarios": list(scenarios),
        }
