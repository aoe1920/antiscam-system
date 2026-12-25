import Link from "next/link";
import { CreditCard, Flag, History, Phone, QrCode } from "lucide-react";

export default function QuickDock() {
  return (
    <nav className="ov-dock" aria-label="Tra cứu nhanh">
      <Link href="/verify?type=phone" className="ov-dpill" data-drop>
        <span className="ov-dico" aria-hidden="true"><Phone size={15} /></span>
        <span className="ov-dlabel">Tra SĐT</span>
      </Link>
      <Link href="/verify?type=bank" className="ov-dpill" data-drop>
        <span className="ov-dico" aria-hidden="true"><CreditCard size={15} /></span>
        <span className="ov-dlabel">Tra STK</span>
      </Link>
      <Link href="/verify?type=qr" className="ov-dpill" title="Quét QR" data-drop>
        <span className="ov-dico" aria-hidden="true"><QrCode size={15} /></span>
        <span className="ov-dlabel">Quét QR</span>
      </Link>
      <Link href="/report" className="ov-dpill" title="Tố cáo" data-drop>
        <span className="ov-dico" aria-hidden="true"><Flag size={15} /></span>
        <span className="ov-dlabel">Tố cáo</span>
      </Link>
      <Link href="/verify#history" className="ov-dpill" title="Lịch sử" data-drop>
        <span className="ov-dico" aria-hidden="true"><History size={15} /></span>
        <span className="ov-dlabel">Lịch sử</span>
      </Link>
    </nav>
  );
}
