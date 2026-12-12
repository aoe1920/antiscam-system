import Link from "next/link";
import TabDock from "./TabDock";
import NotifyBell from "./NotifyBell";

export default function TopBar() {
  return (
    <header className="tbar">
      <a href="#main" className="skip">
        Bỏ qua tới nội dung chính
      </a>
      <Link href="/" className="glass logo focus-ring" data-trail aria-label="SmartGuard, về Tổng quan">
        <span className="logo-orb" aria-hidden="true" />
        SmartGuard
      </Link>
      <TabDock />
      <div className="tbar-end">
        <NotifyBell />
        <Link href="/admin" className="btn btn-icon glass tbar-btn" data-drop data-trail aria-label="QT, trang quản trị">
          QT
        </Link>
      </div>
    </header>
  );
}
