import Link from "next/link";
import { CreditCard, Flag, History, Phone, QrCode } from "lucide-react";

/** Hàng tra cứu nhanh dưới cùng. */
export default function QuickDock() {
  return (
    <nav className="ov-dock" aria-label="Tra cứu nhanh">
      <Link href="/verify?type=phone" className="ov-dpill" data-drop>
        <span className="ov-dico" aria-hidden="true"><Phone size={15} /></span>
        Tra SĐT
      </Link>
      <Link href="/verify?type=bank" className="ov-dpill" data-drop>
        <span className="ov-dico" aria-hidden="true"><CreditCard size={15} /></span>
        Tra STK
      </Link>
      <Link href="/verify?type=qr" className="ov-dcircle" data-drop aria-label="Quét mã QR">
        <QrCode size={16} aria-hidden="true" />
      </Link>
      <Link href="/report" className="ov-dcircle" data-drop aria-label="Gửi tố cáo">
        <Flag size={16} aria-hidden="true" />
      </Link>
      <Link href="/verify#history" className="ov-dcircle" data-drop aria-label="Lịch sử kiểm chứng">
        <History size={16} aria-hidden="true" />
      </Link>
    </nav>
  );
}
