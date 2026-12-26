export type NavItem = { href: string; label: string; adminOnly?: boolean };

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Tổng quan" },
  { href: "/verify", label: "Kiểm chứng" },
  { href: "/report", label: "Tố cáo" },
  { href: "/family", label: "Gia đình" },
  { href: "/admin", label: "Quản trị", adminOnly: true },
];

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

export function navFor(admin: boolean, items: NavItem[] = NAV_ITEMS): NavItem[] {
  return admin ? items : items.filter((it) => !it.adminOnly);
}
