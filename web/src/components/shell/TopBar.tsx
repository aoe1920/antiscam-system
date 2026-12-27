"use client";

import EmbraceMark from "./EmbraceMark";
import Link from "next/link";
import ThemeToggle from "./ThemeToggle";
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
          <EmbraceMark />
        </span>
        <span className="logo-name">SmartGuard</span>
      </Link>
      <TabDock items={navFor(isAdmin(session))} />
      <div className="tbar-end">
        <ThemeToggle />
        <NotifyBell />
        <AccountMenu />
      </div>
    </header>
  );
}
