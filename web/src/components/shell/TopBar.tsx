"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import TabDock from "./TabDock";
import NotifyBell from "./NotifyBell";
import AccountMenu from "./AccountMenu";
import { isAdmin } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { useSession } from "@/lib/useSession";

export default function TopBar() {
  const session = useSession();
  return (
    <header className="tbar">
      <a href="#main" className="skip">
        Bỏ qua tới nội dung chính
      </a>
      <Link href="/" className="glass logo focus-ring" data-trail aria-label="SmartGuard, về Tổng quan">
        <span className="logo-orb" aria-hidden="true">
          <ShieldCheck size={18} strokeWidth={2} />
        </span>
        SmartGuard
      </Link>
      <TabDock items={navFor(isAdmin(session))} />
      <div className="tbar-end">
        <NotifyBell />
        <AccountMenu />
      </div>
    </header>
  );
}
