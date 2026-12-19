"use client";

import { useCallback, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound } from "lucide-react";
import { ROLE_LABEL, clearSession, initialsOf, isAdmin } from "@/lib/auth";
import { useDismiss } from "@/lib/useDismiss";
import { useSession } from "@/lib/useSession";

/** Nút tài khoản trên thanh trên: chưa đăng nhập thì dẫn tới /login, đã đăng nhập thì mở bảng tài khoản. */
export default function AccountMenu() {
  const session = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, wrap, btn);

  if (!session) {
    const here = pathname && pathname !== "/" && !pathname.startsWith("/login") ? `?next=${encodeURIComponent(pathname)}` : "";
    return (
      <Link href={`/login${here}`} className="btn btn-icon glass tbar-btn" data-drop data-trail aria-label="Đăng nhập">
        <UserRound size={18} aria-hidden="true" />
      </Link>
    );
  }

  const { full_name, phone, role } = session.user;
  const initials = initialsOf(full_name);

  return (
    <div className="bell" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="btn btn-icon glass tbar-btn"
        data-drop
        data-trail
        aria-label="Tài khoản"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {initials ? <span aria-hidden="true">{initials}</span> : <UserRound size={18} aria-hidden="true" />}
      </button>
      {open && (
        <div id={panelId} className="bell-panel glass acct-panel" role="region" aria-label="Tài khoản">
          <p className="bell-title">{full_name || phone}</p>
          <p className="bell-muted">
            {phone} · {ROLE_LABEL[role]}
          </p>
          <div className="acct-actions">
            {isAdmin(session) && (
              <Link href="/admin" className="acct-link" onClick={close}>
                Trang quản trị
              </Link>
            )}
            <button
              type="button"
              className="acct-link"
              onClick={() => {
                clearSession();
                setOpen(false);
              }}
            >
              Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
