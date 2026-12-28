"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import PushToggle from "./PushToggle";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { smartGuardApi } from "@/lib/api";
import { formatDistance, toAreaAlerts, type AreaAlert } from "@/lib/area";
import { toFamilyAlerts, type FamilyAlert } from "@/lib/family";
import { countUnread, markSeen, readSeen } from "@/lib/notifySeen";
import { formatPhone } from "@/lib/phone";
import { riskOf, formatScore } from "@/lib/risk";
import { useDismiss } from "@/lib/useDismiss";
import { useSession } from "@/lib/useSession";
import { normalizePhone } from "@/lib/verifyInput";

type Load<T> = { state: "idle" } | { state: "loading" } | { state: "error" } | { state: "ready"; items: T[] };

export const FAMILY_POLL_MS = 60_000;
const FAMILY_SHOWN = 5;

const pad = (n: number) => String(n).padStart(2, "0");
const when = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
const who = (a: FamilyAlert) => a.name ?? formatPhone(a.phone);
const entityText = (v: string) => (/^0\d{9,10}$/.test(v) ? formatPhone(v) : v);

export default function NotifyBell() {
  const session = useSession();
  const me = session ? normalizePhone(session.user.phone) : null;
  const [open, setOpen] = useState(false);
  const [area, setArea] = useState<Load<AreaAlert>>({ state: "idle" });
  const [family, setFamily] = useState<Load<FamilyAlert>>({ state: "idle" });
  const [unread, setUnread] = useState(0);
  const openRef = useRef(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const fetchArea = () => {
    setArea({ state: "loading" });
    smartGuardApi
      .fetchNearbyAlerts()
      .then((d: unknown) => setArea({ state: "ready", items: toAreaAlerts(d) }))
      .catch(() => setArea({ state: "error" }));
  };

  const fetchFamily = useCallback(async () => {
    if (!me) return;
    try {
      const items = toFamilyAlerts(await smartGuardApi.family.alerts(me));
      setFamily({ state: "ready", items });
      if (openRef.current) {
        markSeen(me, items);
        setUnread(0);
      } else {
        setUnread(countUnread(items, readSeen(me)));
      }
    } catch {
      setFamily((f) => (f.state === "ready" ? f : { state: "error" }));
    }
  }, [me]);

  useEffect(() => {
    setFamily({ state: "idle" });
    setUnread(0);
    if (!me) return;
    fetchFamily();
    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    const onMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === "sg-push") fetchFamily();
    };
    sw?.addEventListener("message", onMessage);
    return () => {
      sw?.removeEventListener("message", onMessage);
    };
  }, [me, fetchFamily]);
  useAutoRefresh(fetchFamily, !!me, FAMILY_POLL_MS);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    openRef.current = next;
    if (!next) return;
    if (area.state === "idle" || area.state === "error") fetchArea();
    if (me && family.state === "ready") {
      markSeen(me, family.items);
      setUnread(0);
    }
    if (me && family.state === "error") fetchFamily();
  };

  const close = useCallback(() => {
    setOpen(false);
    openRef.current = false;
  }, []);
  useDismiss(open, close, wrap, btn);

  const areaItems = area.state === "ready" ? area.items : [];
  const familyItems = family.state === "ready" ? family.items.slice(0, FAMILY_SHOWN) : [];

  return (
    <div className="bell" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="btn btn-icon glass tbar-btn"
        data-drop
        data-trail
        aria-label={unread > 0 ? `Thông báo, ${unread} cảnh báo mới từ người thân` : "Thông báo"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
      >
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && (
          <span className="bell-badge" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div id={panelId} className="bell-panel glass nt-panel" role="region" aria-label="Thông báo">
          <p className="bell-title nt-title">Thông báo</p>

          {me ? <PushToggle phone={me} /> : null}

          <section className="nt-sec" aria-labelledby={`${panelId}-fam`}>
            <h3 id={`${panelId}-fam`} className="nt-h">
              Người thân
            </h3>
            {!me && (
              <p className="bell-muted">
                <Link href="/login?next=/family" className="nt-link" onClick={close}>
                  Đăng nhập
                </Link>{" "}
                để nhận cảnh báo khi người thân gặp đối tượng nguy hiểm.
              </p>
            )}
            {me && (family.state === "idle" || family.state === "loading") && <p className="bell-muted">Đang tải…</p>}
            {me && family.state === "error" && (
              <p className="bell-muted">
                Chưa tải được cảnh báo của người thân.{" "}
                <button type="button" className="bell-retry" onClick={fetchFamily}>
                  Thử lại
                </button>
              </p>
            )}
            {me && family.state === "ready" && familyItems.length === 0 && <p className="bell-muted">Chưa có cảnh báo nào từ người thân.</p>}
            {familyItems.length > 0 && (
              <ul className="nt-list" aria-label="Cảnh báo từ người thân">
                {familyItems.map((a) => (
                  <li key={a.id}>
                    <span className="bell-dot nt-sos" aria-hidden="true" />
                    <span className="bell-text">
                      <b>{who(a)}</b> gặp đối tượng nguy hiểm <span className="nt-entity">{entityText(a.entity)}</span>
                      {a.score !== null && ` · điểm ${formatScore(a.score)}/100`}
                    </span>
                    {a.at && (
                      <time className="bell-dist" dateTime={a.at.toISOString()}>
                        {when(a.at)}
                      </time>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {me && (
              <Link href="/family" className="nt-link nt-more" onClick={close}>
                Mở tab Gia đình
              </Link>
            )}
          </section>

          <section className="nt-sec" aria-labelledby={`${panelId}-area`}>
            <h3 id={`${panelId}-area`} className="nt-h">
              Quanh bạn (3 km)
            </h3>
            {area.state === "loading" && <p className="bell-muted">Đang tải…</p>}
            {area.state === "error" && (
              <p className="bell-muted">
                Chưa tải được cảnh báo.{" "}
                <button type="button" className="bell-retry" onClick={fetchArea}>
                  Thử lại
                </button>
              </p>
            )}
            {area.state === "ready" && areaItems.length === 0 && <p className="bell-muted">Chưa có cảnh báo nào quanh khu vực.</p>}
            {areaItems.length > 0 && (
              <ul className="bell-list" aria-label="Cảnh báo quanh bạn">
                {areaItems.map((a) => (
                  <li key={a.id}>
                    <span className="bell-dot" style={{ background: riskOf(a.level).color }} aria-hidden="true" />
                    <span className="bell-text">{a.title}</span>
                    <span className="bell-dist">{formatDistance(a.distance_meters)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
