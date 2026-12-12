import Link from "next/link";
import { Bell } from "lucide-react";
import TabDock from "./TabDock";

export default function TopBar() {
  return (
    <header className="tbar">
      <Link href="/" className="glass logo focus-ring" data-trail aria-label="SmartGuard, về Tổng quan">
        <span className="logo-orb" aria-hidden="true" />
        SmartGuard
      </Link>
      <TabDock />
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-icon glass tbar-btn" data-drop data-trail aria-label="Thông báo">
          <Bell size={18} aria-hidden="true" />
        </button>
        <button type="button" className="btn btn-icon glass tbar-btn" data-drop data-trail aria-label="Tài khoản quản trị viên">
          QT
        </button>
      </div>
    </header>
  );
}
