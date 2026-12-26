"use client";

import { useState } from "react";
import { Phone } from "lucide-react";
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
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (m: FamilyMember, job: () => Promise<unknown>) => {
    setBusy(m.phone);
    try {
      await job();
    } finally {
      setBusy(null);
      setAsking(null);
    }
  };

  return (
    <ul className="fm-list" aria-label="Thành viên gia đình">
      {members.map((m) => {
        const title = titleOf(m);
        const expanded = open === m.phone;
        const optsId = `fm-opts-${m.phone}`;
        const removeLabel = m.status === "pending" ? "Rút lời mời" : "Mời ra khỏi gia đình";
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
              <span className="fm-acts">
                <button
                  type="button"
                  className="fm-btn"
                  aria-expanded={expanded}
                  aria-controls={optsId}
                  aria-label={`Tuỳ chọn cho ${title}`}
                  onClick={() => {
                    setOpen(expanded ? null : m.phone);
                    setAsking(null);
                  }}
                >
                  Tuỳ chọn
                </button>
              </span>
            )}
            {!m.isMe && expanded && (
              <div id={optsId} className="fm-opts" role="group" aria-label={`Tuỳ chọn cho ${title}`}>
                {asking === m.phone ? (
                  <>
                    <span className="fm-ask">
                      {m.status === "pending" ? `Rút lời mời gửi ${title}?` : `Mời ${title} ra khỏi gia đình? Người này sẽ không còn nhận cảnh báo của cả nhà.`}
                    </span>
                    <button type="button" className="fm-btn" data-tone="no" disabled={busy !== null} onClick={() => run(m, () => onRemove(m))}>
                      {removeLabel}
                    </button>
                    <button type="button" className="fm-btn" onClick={() => setAsking(null)}>
                      Thôi
                    </button>
                  </>
                ) : (
                  <>
                    <a className="fm-btn" href={`tel:${m.phone}`}>
                      <Phone size={14} aria-hidden="true" />
                      Gọi điện
                    </a>
                    {m.status === "active" && (
                      <button type="button" className="fm-btn" disabled={busy !== null} aria-pressed={m.muted} onClick={() => run(m, () => onMute(m, !m.muted))}>
                        {m.muted ? "Bật lại thông báo" : "Tắt thông báo"}
                      </button>
                    )}
                    {iAmOwner && (
                      <button type="button" className="fm-btn" data-tone="no" disabled={busy !== null} onClick={() => setAsking(m.phone)}>
                        {removeLabel}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
