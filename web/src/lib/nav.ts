export type NavItem = { href: string; label: string; adminOnly?: boolean };

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Tổng quan" },
  { href: "/verify", label: "Kiểm chứng" },
  { href: "/report", label: "Tố cáo" },
  { href: "/admin", label: "Quản trị", adminOnly: true },
];

/** Trả về href của mục đang mở, so theo từng đoạn đường dẫn. Không khớp thì trả null. */
export function matchNav(pathname: string | null | undefined, items: NavItem[] = NAV_ITEMS): string | null {
  if (!pathname) return null;
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  let best: string | null = null;
  for (const { href } of items) {
    const hit = href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
    if (hit && (best === null || href.length > best.length)) best = href;
  }
  return best;
}

/** Các mục điều hướng người dùng được thấy: mục quản trị chỉ hiện với tài khoản admin. */
export function navFor(admin: boolean, items: NavItem[] = NAV_ITEMS): NavItem[] {
  return admin ? items : items.filter((it) => !it.adminOnly);
}
