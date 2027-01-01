"use client";

import { useEffect, useRef } from "react";
import EmbraceMark from "./EmbraceMark";
import Link from "next/link";
import TextSizeToggle from "./TextSizeToggle";
import ThemeToggle from "./ThemeToggle";
import TabDock from "./TabDock";
import NotifyBell from "./NotifyBell";
import AccountMenu from "./AccountMenu";
import { isAdmin } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { useSession } from "@/lib/useSession";

export default function TopBar() {
  const session = useSession();
  const replay = useRef<HTMLAnchorElement>(null);
  const press = useRef<{ timer: number; x: number; y: number; link: HTMLAnchorElement } | null>(null);
  const suppressClick = useRef(false);

  function cancelHold() {
    if (!press.current) return;
    window.clearTimeout(press.current.timer);
    delete press.current.link.dataset.holding;
    press.current = null;
  }

  useEffect(() => {
    window.addEventListener("blur", cancelHold);
    document.addEventListener("visibilitychange", cancelHold);
    return () => {
      window.removeEventListener("blur", cancelHold);
      document.removeEventListener("visibilitychange", cancelHold);
      cancelHold();
    };
  }, []);

  return (
    <header className="tbar">
      <a href="#main" className="skip">
        Bỏ qua tới nội dung chính
      </a>
      <Link
        href="/" className="glass logo focus-ring" data-trail
        aria-label="SmartGuard, về Tổng quan" draggable={false}
        onPointerDown={event => {
          cancelHold();
          suppressClick.current = false;
          if (!event.isPrimary || event.button !== 0) return;
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          const link = event.currentTarget;
          link.dataset.holding = "true";
          const timer = window.setTimeout(() => {
            suppressClick.current = true;
            cancelHold();
            replay.current?.click();
          }, 1000);
          press.current = { timer, link, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={event => {
          const down = press.current;
          if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 12) {
            suppressClick.current = true;
            cancelHold();
          }
        }}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={event => {
          if (press.current || suppressClick.current) event.preventDefault();
        }}
        onClick={event => {
          if (suppressClick.current && event.detail !== 0) event.preventDefault();
          suppressClick.current = false;
        }}
      >
        <span className="logo-orb" aria-hidden="true">
          <EmbraceMark />
        </span>
        <span className="logo-name">SmartGuard</span>
      </Link>
      <Link ref={replay} className="skip" href="/?intro=1">Xem lại giới thiệu</Link>
      <TabDock items={navFor(isAdmin(session))} />
      <div className="tbar-end">
        <TextSizeToggle />
        <ThemeToggle />
        <NotifyBell />
        <AccountMenu />
      </div>
    </header>
  );
}
