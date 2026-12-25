export interface ScamTip {
  id: string;
  tag: string;
  title: string;
  tip: string;
}

export const SCAM_TIPS: ScamTip[] = [
  { id: "coc-phong-tro", tag: "Cọc phòng trọ", title: "Xem phòng tận nơi rồi mới đặt cọc", tip: "Tra STK nhận cọc trên SmartGuard trước khi chuyển" },
  { id: "gia-danh-cong-an", tag: "Giả danh công an", title: "Công an không gọi điện đòi chuyển tiền", tip: "Cúp máy, gọi lại đường dây nóng chính thức" },
  { id: "viec-nhe-luong-cao", tag: "Việc nhẹ lương cao", title: "Việc thật không bắt nạp tiền trước", tip: "Bị đòi nạp thêm mới rút được tiền thì dừng ngay" },
  { id: "link-gia-mao", tag: "Link giả mạo", title: "Không bấm link lạ báo khóa tài khoản", tip: "Không đọc mã OTP cho bất kỳ ai" },
  { id: "ma-qr", tag: "Mã QR", title: "Soát tên người nhận trước khi chuyển", tip: "Mã QR dán đè tại quầy là chiêu rất phổ biến" },
  { id: "nguoi-than", tag: "Mạo danh người thân", title: "Gọi lại xác nhận trước khi cho mượn tiền", tip: "Tài khoản quen cũng có thể đã bị chiếm" },
];

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export function formatDayLabel(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}
