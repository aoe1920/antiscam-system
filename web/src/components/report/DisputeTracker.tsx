"use client";

import { useEffect, useState, type FormEvent } from "react";
import Field from "@/components/ui/Field";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { toTracked, type TrackedDispute } from "@/lib/dispute";
import { useSession } from "@/lib/useSession";
import { normalizePhone } from "@/lib/verifyInput";

export default function DisputeTracker() {
  const session = useSession();
  return (
    <section className="rp-card rp-card-compact frost" aria-labelledby="trk-title">
      <h2 id="trk-title" className="rp-head">
        Kết quả khiếu nại
      </h2>
      {session && <MyDisputes key={session.user.user_id} />}
      <TrackForm />
    </section>
  );
}

function Tracked({ item }: { item: TrackedDispute }) {
  return (
    <div className="trk-item">
      <p className="trk-status" data-tone={item.tone}>
        {item.status}
      </p>
      <dl className="rp-summary">
        <dt>Mã khiếu nại</dt>
        <dd>{item.id}</dd>
        {item.sentAt && (
          <>
            <dt>Gửi lúc</dt>
            <dd>{item.sentAt}</dd>
          </>
        )}
        {item.tone === "wait"
          ? item.deadline && (
              <>
                <dt>Hạn trả lời</dt>
                <dd>{item.deadline}</dd>
              </>
            )
          : item.answeredAt && (
              <>
                <dt>Trả lời lúc</dt>
                <dd>{item.answeredAt}</dd>
              </>
            )}
        {item.tone !== "wait" && (
          <>
            <dt>Lý do</dt>
            <dd className="trk-note">{item.note || "Người xét hồ sơ không ghi lý do."}</dd>
          </>
        )}
      </dl>
      {item.overdue && <p className="vf-muted">Hồ sơ đã quá hạn trả lời. Quản trị viên được nhắc xử lý hồ sơ này trước.</p>}
    </div>
  );
}

type Mine = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; items: TrackedDispute[] };

function MyDisputes() {
  const [mine, setMine] = useState<Mine>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setMine({ state: "loading" });
    smartGuardApi
      .myDisputes()
      .then((data) => {
        const items = (Array.isArray(data) ? data : []).map(toTracked).filter((x): x is TrackedDispute => x !== null);
        if (live) setMine({ state: "ready", items });
      })
      .catch((err) => {
        if (live) setMine({ state: "error", message: apiErrorMessage(err, "Chưa tải được hồ sơ của bạn.") });
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  if (mine.state === "loading") return <p className="vf-muted">Đang tải hồ sơ của bạn…</p>;
  if (mine.state === "error")
    return (
      <p className="vf-err" role="alert">
        {mine.message}{" "}
        <button type="button" className="vf-link" onClick={() => setAttempt((n) => n + 1)}>
          Thử lại
        </button>
      </p>
    );
  if (mine.items.length === 0) return <p className="vf-muted">Tài khoản này chưa gửi khiếu nại nào.</p>;
  return (
    <ul className="trk-list" aria-label="Khiếu nại bạn đã gửi">
      {mine.items.map((item) => (
        <li key={item.id}>
          <Tracked item={item} />
        </li>
      ))}
    </ul>
  );
}

function TrackForm() {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ code?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [found, setFound] = useState<TrackedDispute | null>(null);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const cleanPhone = normalizePhone(phone.trim());
    const e = {
      code: code.trim() ? undefined : "Nhập mã khiếu nại nhận được khi gửi hồ sơ.",
      phone: /^0\d{9,10}$/.test(cleanPhone) ? undefined : "Số điện thoại phải có 10 hoặc 11 chữ số.",
    };
    setErrors(e);
    if (e.code || e.phone) {
      document.getElementById(e.code ? "trk-code" : "trk-phone")?.focus();
      return;
    }
    setBusy(true);
    setFailure(null);
    setFound(null);
    try {
      const item = toTracked(await smartGuardApi.trackDispute(code.trim(), cleanPhone));
      if (item) setFound(item);
      else setFailure("Chưa đọc được kết quả. Thử lại sau ít phút.");
    } catch (err) {
      setFailure(apiErrorMessage(err, "Chưa tra được hồ sơ. Thử lại sau ít phút."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="trk-form" onSubmit={submit} noValidate aria-busy={busy}>
      <p className="vf-muted">Nhập mã khiếu nại và số điện thoại bạn đã ghi trong hồ sơ.</p>
      <div className="rp-grid">
        <Field id="trk-code" label="Mã khiếu nại" error={errors.code}>
          {(a) => <input {...a} className="vf-field" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />}
        </Field>
        <Field id="trk-phone" label="Số điện thoại trong hồ sơ" error={errors.phone}>
          {(a) => <input {...a} className="vf-field" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}
        </Field>
      </div>
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy}>
          {busy ? "Đang tìm…" : "Xem kết quả"}
        </button>
      </div>
      <div role="status">{found && <Tracked item={found} />}</div>
    </form>
  );
}
