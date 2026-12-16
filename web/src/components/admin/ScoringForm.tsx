"use client";

import { useEffect, useState, type FormEvent } from "react";
import Field from "@/components/ui/Field";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import {
  THRESHOLD_KEYS,
  THRESHOLD_LABEL,
  WEIGHT_KEYS,
  WEIGHT_LABEL,
  checkScoring,
  toForm,
  toPayload,
  type ScoringForm as Form,
} from "@/lib/admin";

interface Props {
  config: Record<string, unknown>;
  onSaved: (cfg: Record<string, unknown>) => void;
}

/** Trọng số chấm điểm (nhập phần trăm) và ngưỡng phân tầng. */
export default function ScoringForm({ config, onSaved }: Props) {
  const [form, setForm] = useState<Form>(() => toForm(config));
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => setForm(toForm(config)), [config]);

  const { errors, sum } = checkScoring(form);
  const visible = shown ? errors : {};
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(config));

  const set = (k: keyof Form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setSaved(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setShown(true);
    if (Object.keys(errors).length) {
      const first = [...WEIGHT_KEYS, ...THRESHOLD_KEYS].find((k) => errors[k]) ?? (errors.sum ? WEIGHT_KEYS[0] : THRESHOLD_KEYS[0]);
      document.getElementById(`ad-${first}`)?.focus();
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const cfg = await smartGuardApi.admin.saveConfigs(toPayload(form));
      onSaved(cfg);
      setSaved(true);
      setShown(false);
    } catch (err) {
      setFailure(apiErrorMessage(err, "Chưa lưu được cấu hình."));
    } finally {
      setBusy(false);
    }
  };

  const num = (k: keyof Form, label: string, suffix: string) => (
    <Field key={k} id={`ad-${k}`} label={label} error={visible[k]}>
      {(a) => (
        <div className="ad-numfield">
          <input {...a} inputMode="numeric" className="vf-field" value={form[k]} onChange={(e) => set(k, e.target.value)} />
          <span aria-hidden="true">{suffix}</span>
        </div>
      )}
    </Field>
  );

  return (
    <form className="ad-panel" onSubmit={submit} noValidate aria-labelledby="ad-scoring-title">
      <h2 id="ad-scoring-title" className="ad-title">
        Trọng số chấm điểm
      </h2>
      <fieldset className="ad-fs">
        <legend className="vf-label">Bốn trọng số cộng lại phải đúng 100%</legend>
        <div className="ad-grid4">{WEIGHT_KEYS.map((k) => num(k, WEIGHT_LABEL[k], "%"))}</div>
        <div className="ad-sum" aria-live="polite">
          <div className="ad-sumbar" aria-hidden="true">
            {WEIGHT_KEYS.map((k) => (
              <span key={k} style={{ flexGrow: Math.max(0, Number(form[k]) || 0) }} />
            ))}
          </div>
          <span data-bad={sum !== 100 || undefined}>Tổng: {sum}%</span>
        </div>
        {visible.sum && <p className="vf-err">{visible.sum}</p>}
      </fieldset>
      <fieldset className="ad-fs">
        <legend className="vf-label">Ngưỡng điểm phân tầng rủi ro (giảm dần)</legend>
        <div className="ad-grid4">{THRESHOLD_KEYS.map((k) => num(k, THRESHOLD_LABEL[k], "điểm"))}</div>
        {visible.order && <p className="vf-err">{visible.order}</p>}
      </fieldset>
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      {saved && (
        <p className="vf-muted" role="status">
          Đã lưu. Thay đổi được ghi vào nhật ký kiểm toán.
        </p>
      )}
      <div className="vf-actions">
        <button type="button" className="rp-back" disabled={!dirty || busy} onClick={() => setForm(toForm(config))}>
          Hoàn tác
        </button>
        <button type="submit" className="vf-go" disabled={!dirty || busy}>
          {busy ? "Đang lưu…" : "Lưu cấu hình"}
        </button>
      </div>
    </form>
  );
}
