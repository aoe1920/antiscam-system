"use client";

import { useEffect, useState } from "react";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { paperLinks, papersOf } from "@/lib/dispute";

type Links = ReturnType<typeof paperLinks>;
type State = { state: "idle" | "busy" | "expired" } | { state: "error"; message: string } | { state: "ready"; links: Links; minutes: number };

export default function DisputePapers({ disputeId, documents }: { disputeId: string; documents: unknown }) {
  const [st, setSt] = useState<State>({ state: "idle" });
  const papers = papersOf(documents);

  useEffect(() => {
    if (st.state !== "ready") return;
    const t = setTimeout(() => setSt({ state: "expired" }), st.minutes * 60_000);
    return () => clearTimeout(t);
  }, [st]);

  if (papers.length === 0) return <span className="dp-muted">Hồ sơ này không có ảnh giấy tờ.</span>;

  const open = async () => {
    setSt({ state: "busy" });
    try {
      const res = await smartGuardApi.admin.disputeDocuments(disputeId);
      setSt({ state: "ready", links: paperLinks(res.documents), minutes: Math.max(1, Math.floor((Number(res.expires_in) || 600) / 60)) });
    } catch (err) {
      setSt({ state: "error", message: apiErrorMessage(err, "Chưa mở được ảnh giấy tờ.") });
    }
  };

  if (st.state === "ready")
    return (
      <div className="grid gap-1.5">
        <ul className="dp-docs" aria-label="Giấy tờ chính chủ">
          {st.links.map((p) => (
            <li key={p.kind}>
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline">
                {p.label}
              </a>
            </li>
          ))}
        </ul>
        <span className="dp-muted">Xem được trong {st.minutes} phút. Lượt mở này đã ghi vào nhật ký.</span>
      </div>
    );

  return (
    <div className="grid justify-items-start gap-2">
      <span>{papers.map((p) => p.label).join(", ")}</span>
      <button type="button" className="rc-go" onClick={() => void open()} disabled={st.state === "busy"}>
        {st.state === "busy" ? "Đang mở…" : st.state === "expired" ? "Mở lại ảnh giấy tờ" : "Mở ảnh giấy tờ"}
      </button>
      {st.state === "expired" && <span className="dp-muted">Đã hết thời gian xem, hãy mở lại.</span>}
      {st.state === "error" && (
        <p className="ad-err" role="alert">
          {st.message}
        </p>
      )}
    </div>
  );
}
