package vn.edu.hcmus.smartguard.domain

data class ScamTip(val tag: String, val title: String, val tip: String)

val ScamTips = listOf(
    ScamTip("Cọc phòng trọ", "Xem phòng tận nơi rồi mới đặt cọc", "Tra STK nhận cọc trên SmartGuard trước khi chuyển"),
    ScamTip("Giả danh công an", "Công an không gọi điện đòi chuyển tiền", "Cúp máy, gọi lại đường dây nóng chính thức"),
    ScamTip("Việc nhẹ lương cao", "Việc thật không bắt nạp tiền trước", "Bị đòi nạp thêm mới rút được tiền thì dừng ngay"),
    ScamTip("Link giả mạo", "Không bấm link lạ báo khóa tài khoản", "Không đọc mã OTP cho bất kỳ ai"),
    ScamTip("Mã QR", "Soát tên người nhận trước khi chuyển", "Mã QR dán đè tại quầy là chiêu rất phổ biến"),
    ScamTip("Mạo danh người thân", "Gọi lại xác nhận trước khi cho mượn tiền", "Tài khoản quen cũng có thể đã bị chiếm")
)
