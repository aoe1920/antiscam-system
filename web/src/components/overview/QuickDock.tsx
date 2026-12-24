import Link from "next/link";
import { CreditCard, Flag, History, Phone, QrCode } from "lucide-react";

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
      <Link href="/verify?type=qr" className="ov-dpill" data-drop>
        <span className="ov-dico" aria-hidden="true"><QrCode size={15} /></span>
        Quét QR
      </Link>
      <Link href="/report" className="ov-dpill" data-drop>
        <span className="ov-dico" aria-hidden="true"><Flag size={15} /></span>
        Tố cáo
      </Link>
      <Link href="/verify#history" className="ov-dpill" data-drop>
        <span className="ov-dico" aria-hidden="true"><History size={15} /></span>
        Lịch sử
      </Link>
    </nav>
  );
}
