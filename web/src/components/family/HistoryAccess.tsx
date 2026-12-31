"use client";

import { useState } from "react";
import { formatPhone } from "@/lib/phone";
import type { FamilyMember } from "@/lib/family";

interface Props {
  members: FamilyMember[];
  onShare: (m: FamilyMember, allowed: boolean) => Promise<unknown>;
}

const nameOf = (m: FamilyMember) => m.name ?? formatPhone(m.phone);

export default function HistoryAccess({ members, onShare }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const viewers = members.filter((m) => m.seesMine).map(nameOf);

  const toggle = async (m: FamilyMember) => {
    setBusy(m.phone);
    try {
      await onShare(m, !m.seesMine);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rp-card frost" aria-labelledby="fm-access">
      <h2 id="fm-access" className="rp-head">
        Ai xem được lịch sử cảnh báo của tôi
      </h2>
      <p className="fm-viewers">
        {viewers.length > 0 ? `Đang xem được: ${viewers.join(", ")}` : "Hiện không ai xem được."}
      </p>
      <p className="vf-muted">
        Người bạn bật chỉ thấy những lần có kết quả nguy hiểm: loại, mức độ và giờ. Họ không thấy số điện thoại, số tài khoản hay nội dung tin nhắn.
        Chỉ bạn bật hoặc tắt được.
      </p>
      <ul className="fm-list" aria-label="Quyền xem lịch sử của tôi">
        {members.map((m) => (
          <li key={m.phone} className="fm-access-row">
            <button type="button" role="switch" className="fm-switch" aria-checked={m.seesMine} disabled={busy !== null} onClick={() => toggle(m)}>
              <span>
                <b>{nameOf(m)}</b> <span className="fm-sub">{m.seesMine ? "Đang xem được" : "Không xem được"}</span>
              </span>
              <span className="nt-knob" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
