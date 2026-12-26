"use client";

import { useState } from "react";
import { initialsOf } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { memberTitle, type FamilyMember } from "@/lib/family";

export interface MemberAction {
  label: string;
  run: (m: FamilyMember) => Promise<void>;
  primary?: boolean;
  confirm?: string;
}

interface Props {
  label: string;
  members: FamilyMember[];
  empty: string;
  pendingText: string;
  actionsFor: (m: FamilyMember) => MemberAction[];
}

export default function MemberList({ label, members, empty, pendingText, actionsFor }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ phone: string; action: MemberAction } | null>(null);

  if (members.length === 0) return <p className="vf-muted">{empty}</p>;

  const run = async (m: FamilyMember, a: MemberAction) => {
    setAsking(null);
    setBusy(m.phone);
    try {
      await a.run(m);
    } finally {
      setBusy(null);
    }
  };

  return (
    <ul className="fm-list" aria-label={label}>
      {members.map((m) => {
        const title = memberTitle(m);
        const ask = asking?.phone === m.phone ? asking.action : null;
        return (
          <li key={m.phone} className="fm-item" data-pending={m.confirmed ? undefined : ""} aria-busy={busy === m.phone}>
            <span className="fm-avatar" aria-hidden="true">
              {m.name ? initialsOf(m.name) : (m.relationship || m.phone).slice(0, 1).toUpperCase()}
            </span>
            <span className="fm-who">
              <b>{title}</b>
              <span className="fm-sub">
                {m.relationship}
                {m.name ? ` · ${formatPhone(m.phone)}` : ""}
              </span>
              <span className="fm-state">{m.confirmed ? "Đã liên kết" : pendingText}</span>
            </span>
            <span className="fm-acts">
              {ask ? (
                <>
                  <span className="fm-ask">{ask.confirm}</span>
                  <button type="button" className="fm-btn" data-tone="no" onClick={() => run(m, ask)}>
                    {ask.label}
                  </button>
                  <button type="button" className="fm-btn" onClick={() => setAsking(null)}>
                    Thôi
                  </button>
                </>
              ) : (
                actionsFor(m).map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    className="fm-btn"
                    data-primary={a.primary ? "" : undefined}
                    disabled={busy !== null}
                    aria-label={`${a.label}: ${title}`}
                    onClick={() => (a.confirm ? setAsking({ phone: m.phone, action: a }) : run(m, a))}
                  >
                    {a.label}
                  </button>
                ))
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
