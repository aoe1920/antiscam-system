import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import InstallSteps from "@/components/extension/InstallSteps";
import "./extension.css";

export const metadata: Metadata = {
  title: "Tiện ích trình duyệt",
  description: "Tải và cài tiện ích SmartGuard để được cảnh báo ngay khi mở trang lừa đảo trên Chrome hoặc Edge",
};

export default function ExtensionPage() {
  return (
    <div className="vf-stage">
      <article className="rp-card frost ext-page">
        <h1 className="ext-title">Được cảnh báo ngay khi mở trang lừa đảo</h1>
        <p>
          Tiện ích SmartGuard tự kiểm tra trang bạn mở trên máy tính. Gặp trang lừa đảo, tiện ích dừng lại và hỏi bạn trước khi vào. Trang bình
          thường thì không hiện gì.
        </p>
        <div className="vf-actions ext-get">
          <p className="vf-muted">Miễn phí, dùng trên máy tính có Chrome hoặc Edge.</p>
          <a href="/downloads/smartguard-extension.zip" download className="vf-go" data-drop>
            <Download size={18} aria-hidden="true" />
            Tải tiện ích
          </a>
        </div>

        <section aria-labelledby="ext-steps-title">
          <h2 id="ext-steps-title" className="rp-head">
            Cài trong khoảng 2 phút
          </h2>
          <InstallSteps />
        </section>

        <section aria-labelledby="ext-try-title">
          <h2 id="ext-try-title" className="rp-head">
            Thử xem đã chạy chưa
          </h2>
          <p>
            Gõ <b>vietcombank-xacthuc.top</b> vào ô địa chỉ rồi nhấn Enter. Đây là địa chỉ giả để thử. Nếu thấy trang cảnh báo màu đỏ của SmartGuard thì tiện ích đang bảo vệ bạn.
          </p>
        </section>

        <section aria-labelledby="ext-privacy-title">
          <h2 id="ext-privacy-title" className="rp-head">
            Tiện ích biết gì về bạn
          </h2>
          <p>
            Tiện ích chỉ gửi tên trang bạn mở, ví dụ shop.example.vn, để SmartGuard kiểm tra. Tiện ích không đọc nội dung trang, mật khẩu hay tin nhắn. Muốn thôi dùng, bấm Xóa ở mục SmartGuard trong trang quản lý tiện ích.
          </p>
        </section>

        <Link href="/verify" className="vf-link ext-back">
          Quay về trang Kiểm chứng
        </Link>
      </article>
    </div>
  );
}
