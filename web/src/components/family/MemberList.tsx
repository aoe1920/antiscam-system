"use client";

import { useRef, useState } from "react";
import MoreMenu, { type MoreItem, type MoreMenuHandle } from "@/components/ui/MoreMenu";
import { initialsOf } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import type { FamilyMember } from "@/lib/family";

interface Props {
  members: FamilyMember[];
  iAmOwner: boolean;
  onMute: (m: FamilyMember, muted: boolean) => Promise<unknown>;
  onRemove: (m: FamilyMember) => Promise<unknown>;
}

const titleOf = (m: FamilyMember) => m.name ?? formatPhone(m.phone);

function stateOf(m: FamilyMember): string {
  if (m.status === "pending") return "Chờ đồng ý lời mời";
  if (m.isMe) return "Đang trong gia đình";
  return m.muted ? "Bạn đã tắt thông báo từ người này" : "Đang trong gia đình";
}

export default function MemberList({ members, iAmOwner, onMute, onRemove }: Props) {
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const menus = useRef(new Map<string, MoreMenuHandle>());

  const run = async (m: FamilyMember, job: () => Promise<unknown>) => {
    setBusy(m.phone);
    try {
      await job();
    } finally {
      setBusy(null);
      setAsking(null);
    }
  };

  const cancel = (m: FamilyMember) => {
    setAsking(null);
    menus.current.get(m.phone)?.focus();
  };

  return (
    <ul className="fm-list" aria-label="Thành viên gia đình">
      {members.map((m) => {
        const title = titleOf(m);
        const removeLabel = m.status === "pending" ? "Rút lời mời" : "Mời ra khỏi gia đình";
        const items: MoreItem[] = [{ label: "Gọi điện", href: `tel:${m.phone}` }];
        if (m.status === "active") {
          items.push({ label: m.muted ? "Bật lại thông báo" : "Tắt thông báo", disabled: busy !== null, onSelect: () => run(m, () => onMute(m, !m.muted)) });
        }
        if (iAmOwner) items.push({ label: removeLabel, tone: "no", onSelect: () => setAsking(m.phone) });
        return (
          <li key={m.phone} className="fm-item" data-pending={m.status === "pending" ? "" : undefined} data-muted={m.muted ? "" : undefined} aria-busy={busy === m.phone}>
            <span className="fm-avatar" aria-hidden="true">
              {m.name ? initialsOf(m.name) : m.phone.slice(-2)}
            </span>
            <span className="fm-who">
              <b>
                {title}
                {m.isMe && <span className="fm-tag">Bạn</span>}
                {m.isOwner && <span className="fm-tag" data-owner="">Chủ gia đình</span>}
              </b>
              {m.name && <span className="fm-sub">{formatPhone(m.phone)}</span>}
              <span className="fm-state">{stateOf(m)}</span>
            </span>
            {!m.isMe && (
              <MoreMenu
                ref={(h) => {
                  if (h) menus.current.set(m.phone, h);
                  else menus.current.delete(m.phone);
                }}
                label={`Tuỳ chọn cho ${title}`}
                items={items}
              />
            )}
            {!m.isMe && asking === m.phone && (
              <div className="fm-opts" role="group" aria-label={`Xác nhận ${removeLabel.toLowerCase()}`}>
                <span className="fm-ask">
                  {m.status === "pending" ? `Rút lời mời gửi ${title}?` : `Mời ${title} ra khỏi gia đình? Người này sẽ không còn nhận cảnh báo của cả nhà.`}
                </span>
                <button type="button" className="fm-btn" data-tone="no" autoFocus disabled={busy !== null} onClick={() => run(m, () => onRemove(m))}>
                  {removeLabel}
                </button>
                <button type="button" className="fm-btn" onClick={() => cancel(m)}>
                  Thôi
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
