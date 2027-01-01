"use client";

import { useCallback, useRef, useState } from "react";
import DetailSheet from "@/components/overview/DetailSheet";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { toSharedResults, type FamilyMember, type SharedResult } from "@/lib/family";
import { formatPhone } from "@/lib/phone";
import { riskOf } from "@/lib/risk";

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; items: SharedResult[] };

interface Props {
  myPhone: string;
  members: FamilyMember[];
}

const pad = (n: number) => String(n).padStart(2, "0");
const when = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())} ngày ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const nameOf = (m: FamilyMember) => m.name ?? formatPhone(m.phone);

export default function SharedHistory({ myPhone, members }: Props) {
  const [open, setOpen] = useState<FamilyMember | null>(null);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const request = useRef(0);
  const close = useCallback(() => setOpen(null), []);

  const show = async (m: FamilyMember) => {
    const id = ++request.current;
    setOpen(m);
    setLoad({ state: "loading" });
    let next: Load;
    try {
      next = { state: "ready", items: toSharedResults(await smartGuardApi.family.history(myPhone, m.phone)) };
    } catch (err) {
      next = { state: "error", message: apiErrorMessage(err, "Chưa tải được lịch sử. Thử lại sau ít phút.") };
    }
    if (id === request.current) setLoad(next);
  };

  return (
    <section className="rp-card frost" aria-labelledby="fm-shared">
      <h2 id="fm-shared" className="rp-head">
        Người thân cho tôi xem lịch sử
      </h2>
      <ul className="fm-list" aria-label="Người thân cho tôi xem lịch sử">
        {members.map((m) => (
          <li key={m.phone} className="fm-access-row fm-shared-row">
            <b>{nameOf(m)}</b>
            <button type="button" className="fm-btn" aria-label={`Xem lịch sử cảnh báo của ${nameOf(m)}`} onClick={() => show(m)}>
              Xem lịch sử
            </button>
          </li>
        ))}
      </ul>
      <DetailSheet
        open={open !== null}
        onClose={close}
        title={open ? `Cảnh báo của ${nameOf(open)}` : ""}
        subtitle="Chỉ gồm những lần có kết quả nguy hiểm."
      >
        {load.state === "loading" && <p className="vf-muted">Đang tải…</p>}
        {load.state === "error" && (
          <p className="vf-err" role="alert">
            {load.message}
          </p>
        )}
        {load.state === "ready" && load.items.length === 0 && <p className="vf-muted">Chưa có lần nào nguy hiểm.</p>}
        {load.state === "ready" && load.items.length > 0 && (
          <ul className="fm-results" aria-label="Lịch sử cảnh báo">
            {load.items.map((r, i) => (
              <li key={i}>
                <b>{r.label}</b>
                <span>{riskOf(r.level).label}</span>
                {r.at && <time dateTime={r.at.toISOString()}>{when(r.at)}</time>}
              </li>
            ))}
          </ul>
        )}
      </DetailSheet>
    </section>
  );
}
