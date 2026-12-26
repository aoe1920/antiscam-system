package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class NormalMessagesTest {
    private val messages = listOf(
        "Ma OTP cua ban la 12345678. Khong chia se ma nay voi bat ky ai.",
        "Vietcombank: Mã xác thực 482913 có hiệu lực trong 3 phút.",
        "TK 0071xxxx890 +1,500,000VND luc 09:15 26/12. SD: 3,250,000VND",
        "Đơn hàng 840123456789 đang được giao, thu hộ 250.000đ",
        "Mã đơn 123456789012 đã xuất kho",
        "Bạn đã thanh toán 1.250.000đ cho hóa đơn điện tháng 12",
        "Số CCCD 079204001234 đã được cập nhật",
        "CMND 123456789 hợp lệ",
        "Hẹn gặp lúc 8h30 ngày 27/12/2026 ở phòng E304",
        "Lịch thi: 07:30 28-12-2026, phòng C201, mã môn CSC10009",
        "Hóa đơn số 00012345678 trị giá 350.000đ",
        "Mật khẩu wifi: 88888888",
        "Mã giao dịch 98765432101234 thành công",
        "Hợp đồng 2026001234567 hết hạn ngày 31/12",
        "Mẹ ơi con về tới nơi rồi nha",
        "Tổng đài 19001234 hỗ trợ 24/7",
        "Cước tháng 12 là 185.000 đồng, hạn 31/12/2026",
        "Code đăng nhập của bạn: 55667788",
        "Bạn có 1 bưu phẩm mã VN123456789VN",
        "Điểm trung bình học kỳ của bạn là 8.25"
    )

    @Test
    fun ordinaryMessagesHaveNothingToCheckSoNoAlertCanAppear() {
        assertEquals(20, messages.size)
        for (text in messages) assertEquals("text=$text", emptyList<Pair<String, String>>(), EntityExtractor.extractIdentifiersOnly(text))
    }
}
