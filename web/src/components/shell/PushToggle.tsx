"use client";

import { useEffect, useId, useState } from "react";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { PushSetupError, disablePush, enablePush, pushState, type PushState } from "@/lib/webPush";

type Note = { text: string; error?: boolean } | null;

export default function PushToggle({ phone }: { phone: string }) {
  const [state, setState] = useState<PushState | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const hint = useId();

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
    <div className="nt-push" role="group" aria-label="Thông báo trên máy tính">
      {state === "unsupported" && <p className="bell-muted">Trình duyệt này chưa hỗ trợ thông báo. Hãy dùng Chrome, Edge, Firefox hoặc Safari bản mới.</p>}
      {state === "denied" && <p className="nt-err">Bạn đã chặn thông báo của SmartGuard. Mở cài đặt trang trong trình duyệt, cho phép thông báo rồi tải lại trang.</p>}
      {(state === "on" || state === "off") && (
        <>
          <button type="button" role="switch" className="nt-switch" aria-checked={state === "on"} aria-describedby={hint} disabled={busy} onClick={toggle}>
            <span className="nt-label">Nhận cảnh báo trên máy tính này</span>
            <span className="nt-knob" aria-hidden="true" />
          </button>
          <small id={hint} className="nt-hint">
            Hiện cả khi bạn không mở SmartGuard
          </small>
          {state === "on" && (
            <button type="button" className="nt-test" disabled={busy} onClick={test}>
              Gửi thử
            </button>
          )}
        </>
      )}
      {note && (
        <p className={note.error ? "nt-err" : "bell-muted"} role={note.error ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
