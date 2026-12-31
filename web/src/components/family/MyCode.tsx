"use client";

import { useCallback, useEffect, useState } from "react";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";

type State = { state: "idle" } | { state: "loading" } | { state: "error"; message: string } | { state: "ready"; rows: string[]; endsAt: number };

const QUIET = 4;

const cellsOf = (rows: string[]) =>
  rows.flatMap((row, y) => Array.from(row).map((c, x) => (c === "1" ? `M${x} ${y}h1v1h-1z` : ""))).join("");

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export default function MyCode({ phone }: { phone: string }) {
  const [code, setCode] = useState<State>({ state: "idle" });
  const [left, setLeft] = useState(0);
  const endsAt = code.state === "ready" ? code.endsAt : null;

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endsAt]);

  const create = useCallback(async () => {
    setCode({ state: "loading" });
    try {
      const made = await smartGuardApi.family.myCode(phone);
      setLeft(made.expires_in_sec);
      setCode({ state: "ready", rows: made.qr, endsAt: Date.now() + made.expires_in_sec * 1000 });
    } catch (err) {
      setCode({ state: "error", message: apiErrorMessage(err, "Chưa tạo được mã. Thử lại sau ít phút.") });
    }
  }, [phone]);

  const live = code.state === "ready" && left > 0;
  const size = code.state === "ready" ? code.rows.length + QUIET * 2 : 0;

  return (
    <div className="fm-code">
      <p className="vf-muted">
        Đưa mã này cho người thân quét bằng SmartGuard. Quét xong, lời mời hiện ở đầu trang này và bạn bấm Đồng ý để vào gia đình.
      </p>
      {live && (
        <>
          <svg className="fm-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Mã QR của tôi" shapeRendering="crispEdges">
            <rect width={size} height={size} fill="#fff" />
            <path d={cellsOf(code.rows)} transform={`translate(${QUIET} ${QUIET})`} fill="#0b1224" />
          </svg>
          <p className="fm-left">
            Dùng được một lần, còn <b>{clock(left)}</b>
          </p>
        </>
      )}
      {code.state === "ready" && !live && (
        <p className="fm-left" role="status">
          Mã đã hết hạn. Hãy tạo mã mới.
        </p>
      )}
      {code.state === "error" && (
        <p className="vf-err" role="alert">
          {code.message}
        </p>
      )}
      <button type="button" className={live ? "fm-btn" : "vf-go"} onClick={create} disabled={code.state === "loading"} data-drop>
        {code.state === "loading" ? "Đang tạo mã…" : code.state === "idle" ? "Hiện mã của tôi" : "Tạo mã mới"}
      </button>
    </div>
  );
}
