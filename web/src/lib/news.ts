export interface NewsItem {
  id: string;
  tag: string;
  title: string;
  /** Thời điểm đăng, ISO 8601 */
  publishedAt: string;
}

/** Bản tin cảnh báo tĩnh. Backend chưa có API tin tức nên tạm để ở đây. */
export const NEWS: NewsItem[] = [
  { id: "coc-phong-tro", tag: "Cọc phòng trọ", title: "Mùa nhập học, chiêu cọc giữ phòng trọ online quay lại", publishedAt: "2026-12-12T09:30:00+07:00" },
  { id: "gia-danh-cong-an", tag: "Giả danh công an", title: "Cuộc gọi tự xưng công an yêu cầu cài ứng dụng để định danh", publishedAt: "2026-12-12T06:15:00+07:00" },
  { id: "viec-nhe-luong-cao", tag: "Việc nhẹ lương cao", title: "Làm nhiệm vụ online: nạp tiền trước, nhận hoa hồng sau", publishedAt: "2026-12-11T20:40:00+07:00" },
  { id: "link-gia-mao", tag: "Link giả mạo", title: "Tin nhắn chứa link giả trang đăng nhập ngân hàng", publishedAt: "2026-12-11T14:05:00+07:00" },
  { id: "ma-qr", tag: "Mã QR", title: "Mã QR thanh toán bị dán đè tại quầy bán hàng", publishedAt: "2026-12-10T18:20:00+07:00" },
];

const pad = (n: number) => String(n).padStart(2, "0");

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Đăng lúc 09:30 hôm nay", "Đăng hôm qua lúc 20:40", "Đăng ngày 10/12 lúc 18:20". Ngày lỗi trả về chuỗi rỗng. */
export function formatPublished(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (sameDay(d, now)) return `Đăng lúc ${time} hôm nay`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return `Đăng hôm qua lúc ${time}`;
  return `Đăng ngày ${pad(d.getDate())}/${pad(d.getMonth() + 1)} lúc ${time}`;
}

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** "Thứ Bảy 12" */
export function formatDayLabel(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}
