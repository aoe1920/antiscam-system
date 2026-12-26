"use client";

import { useEffect, useState } from "react";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { PushSetupError, disablePush, enablePush, pushState, type PushState } from "@/lib/webPush";

type Note = { text: string; error?: boolean } | null;

export default function PushCard({ phone }: { phone: string }) {
  const [state, setState] = useState<PushState | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  useEffect(() => {
    let alive = true;
    setState("loading");
    pushState(phone).then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, [phone]);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      if (state === "on") {
        await disablePush(phone);
        setState("off");
        setNote({ text: "Đã tắt thông báo trên máy tính này." });
      } else {
        await enablePush(phone);
        setState("on");
        setNote({ text: "Đã bật. Máy tính này sẽ hiện cảnh báo khi người thân gặp nguy hiểm." });
      }
    } catch (err) {
      if (err instanceof PushSetupError) {
        if (err.reason === "denied") setState(await pushState(phone));
        setNote({ text: err.message, error: true });
      } else {
        setNote({ text: apiErrorMessage(err, "Chưa bật được thông báo, thử lại sau."), error: true });
      }
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await smartGuardApi.push.test(phone);
      setNote(r.sent > 0 ? { text: "Đã gửi thử, thông báo sẽ hiện sau vài giây." } : { text: "Chưa gửi được thông báo thử.", error: true });
    } catch (err) {
      setNote({ text: apiErrorMessage(err, "Chưa gửi được thông báo thử."), error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rp-card frost" aria-labelledby="fm-push">
      <div>
        <h2 id="fm-push" className="rp-head">
          Thông báo trên máy tính
        </h2>
        <p className="vf-muted">Khi người thân gặp đối tượng nguy hiểm, máy tính này hiện cảnh báo kể cả khi bạn không mở SmartGuard.</p>
      </div>
      {state === "unsupported" && <p className="vf-muted">Trình duyệt này chưa hỗ trợ thông báo. Hãy dùng Chrome, Edge, Firefox hoặc Safari bản mới.</p>}
      {state === "denied" && <p className="vf-err">Bạn đã chặn thông báo của SmartGuard. Mở cài đặt trang trong trình duyệt, cho phép thông báo rồi tải lại trang.</p>}
      {(state === "on" || state === "off") && (
        <div className="fm-push">
          <button type="button" role="switch" className="fm-switch" aria-checked={state === "on"} disabled={busy} onClick={toggle}>
            <span className="fm-knob" aria-hidden="true" />
            Nhận cảnh báo trên máy tính này
          </button>
          {state === "on" && (
            <button type="button" className="fm-btn" disabled={busy} onClick={test}>
              Gửi thử
            </button>
          )}
        </div>
      )}
      {note && (
        <p className={note.error ? "vf-err" : "vf-muted"} role={note.error ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </section>
  );
}
