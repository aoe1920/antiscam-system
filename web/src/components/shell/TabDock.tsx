"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Flag, Home, Settings2, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { NAV_ITEMS, matchNav, type NavItem } from "@/lib/nav";

const TAB_ICON: Record<string, LucideIcon> = {
  "/": Home,
  "/verify": ShieldCheck,
  "/report": Flag,
  "/family": Users,
  "/admin": Settings2,
};

type Bubble = { left: number; top: number; width: number; height: number } | null;

export default function TabDock({ items = NAV_ITEMS }: { items?: NavItem[] }) {
  const pathname = usePathname();
  const active = matchNav(pathname, items);
  const dockRef = useRef<HTMLDivElement>(null);
  const [bubble, setBubble] = useState<Bubble>(null);
  const [stretch, setStretch] = useState(0);
  const first = useRef(true);

  const place = useCallback(() => {
    const el = dockRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el) return setBubble(null);
    setBubble({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight });
  }, []);

  useLayoutEffect(() => {
    place();
    if (first.current) first.current = false;
    else setStretch((n) => n + 1);
    let alive = true;
    document.fonts?.ready.then(() => alive && place());
    return () => {
      alive = false;
    };
  }, [active, items.length, place]);

  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place());
    ro.observe(dock);
    dock.querySelectorAll<HTMLElement>("a").forEach((a) => ro.observe(a));
    return () => ro.disconnect();
  }, [items.length, place]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const links = Array.from(dockRef.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % links.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + links.length) % links.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = links.length - 1;
    if (next < 0) return;
    e.preventDefault();
    links[next].focus();
  };

  return (
    <nav aria-label="Điều hướng chính">
      <div ref={dockRef} className="dock glass" data-trail="layer" onKeyDown={onKeyDown}>
        <span className="trail-layer" aria-hidden="true" />
        {bubble && (
          <span
            key={stretch}
            className={stretch ? "bubble go" : "bubble"}
            aria-hidden="true"
            data-testid="dock-bubble"
            style={bubble}
          />
        )}
        {items.map((it) => {
          const Icon = TAB_ICON[it.href];
          return (
            <Link
              key={it.href}
              href={it.href}
              className="tab focus-ring"
              aria-current={it.href === active ? "page" : undefined}
            >
              {Icon && <Icon className="tab-ico" size={18} strokeWidth={2} aria-hidden="true" />}
              <span className="tab-label">{it.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
