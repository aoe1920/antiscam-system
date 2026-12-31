import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Chính sách bảo mật",
  description: "Chính sách thu thập, sử dụng và bảo vệ dữ liệu người dùng trên SmartGuard",
};

const SECTIONS = [
  {
    title: "1. Dữ liệu chúng tôi thu thập",
    items: [
      "Tài khoản đăng nhập bằng Google: chỉ nhận tên hiển thị, địa chỉ email và mã định danh tài khoản (sub) thông qua Google Identity Services. SmartGuard không truy cập mật khẩu, danh bạ hay Google Drive của bạn.",
      "Tài khoản đăng nhập bằng số điện thoại: họ tên, số điện thoại, email (tùy chọn) và mật khẩu đã được băm một chiều (PBKDF2-SHA256).",
      "Dữ liệu kiểm chứng và báo cáo: số điện thoại, số tài khoản ngân hàng, đường dẫn, chuỗi QR, nội dung văn bản hoặc ảnh bằng chứng bạn chủ động gửi lên để phân tích hoặc tố cáo.",
      "Hồ sơ khiếu nại gỡ nhãn: họ tên, số điện thoại, ảnh hai mặt CCCD và giấy xác nhận của ngân hàng (nếu có). Số CCCD không được lưu, hệ thống chỉ giữ một mã rút gọn để đối chiếu.",
      "Vị trí địa lý: chỉ được đọc trên trình duyệt/ứng dụng khi bạn cấp quyền, dùng để hiển thị cảnh báo trong bán kính 3 km quanh bạn.",
      "Thông báo khẩn cấp (Android): mã FCM token của thiết bị để chuyển tiếp tín hiệu SOS tới người bảo hộ đã được xác nhận.",
    ],
  },
  {
    title: "2. Mục đích sử dụng dữ liệu",
    items: [
      "Xác thực phiên đăng nhập và đồng bộ điểm uy tín người báo cáo giữa Web và ứng dụng Android.",
      "Đối chiếu, phân tích rủi ro lừa đảo và xây dựng đồ thị liên kết thực thể cảnh báo cộng đồng.",
      "Hỗ trợ kiểm duyệt báo cáo, xử lý khiếu nại gỡ nhãn và phát hiện hành vi báo cáo rác.",
      "Gửi cảnh báo khẩn cấp SOS cho người bảo hộ đã liên kết khi có yêu cầu từ thiết bị của bạn.",
    ],
  },
  {
    title: "3. Bảo mật và lưu trữ",
    items: [
      "Mọi kết nối giữa trình duyệt, ứng dụng di động và máy chủ đều được mã hóa qua HTTPS/TLS.",
      "Dữ liệu có cấu trúc và đồ thị liên kết được lưu trữ trên Supabase PostgreSQL và Neo4j AuraDB với phân quyền quản trị chặt chẽ.",
      "Ảnh giấy tờ trong hồ sơ khiếu nại nằm ở kho riêng tư, đã xóa thông tin vị trí chụp. Chỉ quản trị viên xét hồ sơ mở được, mỗi lần xem tối đa 10 phút và được ghi vào nhật ký. Ảnh bị xóa 30 ngày sau khi hồ sơ có kết quả.",
      "SmartGuard không bán, cho thuê hoặc chia sẻ thông tin cá nhân cho bên thứ ba vì mục đích quảng cáo.",
      "Khi kiểm tra đường dẫn, hệ thống có thể đối chiếu ẩn danh với danh sách đe dọa công khai như Google Safe Browsing, OpenPhish, URLhaus và NCSC.",
    ],
  },
  {
    title: "4. Quyền của người dùng",
    items: [
      "Thu hồi quyền truy cập vị trí hoặc thông báo bất kỳ lúc nào trong phần cài đặt của trình duyệt hoặc điện thoại.",
      "Gửi khiếu nại gỡ nhãn tại trang Tố cáo / Khiếu nại nếu thông tin liên quan đến bạn bị gắn nhãn chưa chính xác.",
      "Yêu cầu xem, chỉnh sửa hoặc xóa dữ liệu tài khoản cá nhân thông qua kênh liên hệ bên dưới.",
    ],
  },
  {
    title: "5. Liên hệ",
    items: [
      "Nếu có câu hỏi về quyền riêng tư hoặc yêu cầu xóa dữ liệu, vui lòng mở yêu cầu tại kho mã nguồn chính thức của dự án trên GitHub.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="vf-stage">
      <article className="rp-card frost grid gap-5">
        <header className="grid gap-1.5">
          <h1 className="rp-head">Chính sách bảo mật SmartGuard</h1>
          <p className="vf-muted">Cập nhật lần cuối: 31/12/2026</p>
        </header>

        <p className="text-sm leading-relaxed text-[#29364d]">
          SmartGuard cam kết tôn trọng và bảo vệ quyền riêng tư của người dùng khi sử dụng nền tảng
          kiểm chứng và cảnh báo lừa đảo trực tuyến trên Web và ứng dụng Android.
        </p>

        {SECTIONS.map((section) => (
          <section key={section.title} className="grid gap-2">
            <h2 className="text-[15px] font-semibold text-[#1d2536]">{section.title}</h2>
            <ul className="list-disc pl-5 grid gap-1.5 text-sm leading-relaxed text-[#29364d]">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1d2536]/10 text-sm">
          <Link href="/" className="vf-link">
            Quay về Tổng quan
          </Link>
          <a
            href="https://github.com/aoe1920/antiscam-system/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="vf-link"
          >
            Liên hệ qua GitHub
          </a>
        </div>
      </article>
    </div>
  );
}
