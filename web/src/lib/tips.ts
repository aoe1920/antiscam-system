export interface ScamTip {
  id: string;
  tag: string;
  title: string;
  tip: string;
}

export const SCAM_TIPS: ScamTip[] = [
  {
    id: "coc-phong-tro",
    tag: "Cọc phòng trọ",
    title: "Bị hối chuyển cọc giữ phòng khi chưa xem phòng",
    tip: "Chỉ đặt cọc sau khi xem phòng tận nơi và gặp chủ nhà. Tra số tài khoản nhận cọc trên SmartGuard trước khi chuyển.",
  },
  {
    id: "gia-danh-cong-an",
    tag: "Giả danh công an",
    title: "Cuộc gọi tự xưng công an, tòa án đòi chuyển tiền",
    tip: "Cơ quan chức năng không làm việc qua điện thoại hay đòi chuyển tiền. Hãy cúp máy và gọi lại đường dây nóng chính thức.",
  },
  {
    id: "viec-nhe-luong-cao",
    tag: "Việc nhẹ lương cao",
    title: "Làm nhiệm vụ online, phải nạp tiền trước mới nhận hoa hồng",
    tip: "Công việc thật không bắt bạn bỏ tiền ra trước. Khi bị yêu cầu nạp thêm để rút tiền, hãy dừng lại ngay.",
  },
  {
    id: "link-gia-mao",
    tag: "Link giả mạo",
    title: "Tin nhắn báo khóa tài khoản, kèm link đăng nhập ngân hàng",
    tip: "Không bấm link trong tin nhắn. Chỉ đăng nhập qua ứng dụng ngân hàng chính thức và không đọc mã OTP cho bất kỳ ai.",
  },
  {
    id: "ma-qr",
    tag: "Mã QR",
    title: "Mã QR thanh toán bị dán đè tại quầy bán hàng",
    tip: "Trước khi xác nhận chuyển tiền, xem kỹ tên người nhận hiện trên ứng dụng ngân hàng có đúng tên cửa hàng không.",
  },
  {
    id: "nguoi-than",
    tag: "Mạo danh người thân",
    title: "Người quen nhắn mượn tiền gấp qua mạng xã hội",
    tip: "Gọi điện hoặc gọi video cho chính người đó để xác nhận trước khi chuyển, kể cả khi tin nhắn đến từ tài khoản quen.",
  },
];

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export function formatDayLabel(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}
