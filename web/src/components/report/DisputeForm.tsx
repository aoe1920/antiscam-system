"use client";

import { useState, type FormEvent } from "react";
import Field from "@/components/ui/Field";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { normalizePhone } from "@/lib/verifyInput";
import { formatDeadline, validateDispute, type DisputeDraft, type DisputeField, type Errors } from "@/lib/reportForm";

const EMPTY: DisputeDraft = { reportId: "", name: "", phone: "", citizenId: "", reason: "" };
const ORDER: DisputeField[] = ["reportId", "name", "phone", "citizenId", "reason"];

/** Chủ tài khoản bị gắn nhãn nhầm gửi khiếu nại. CCCD chỉ được backend lưu dạng băm. */
export default function DisputeForm() {
  const [d, setD] = useState<DisputeDraft>(EMPTY);
  const [errors, setErrors] = useState<Errors<DisputeField>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; deadline: string } | null>(null);

  const set = (k: DisputeField, v: string) => {
    setD((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e = validateDispute(d);
    const first = ORDER.find((k) => e[k]);
    if (first) {
      setErrors(e);
      document.getElementById(`dp-${first}`)?.focus();
      return;
    }
    setErrors({});
    setFailure(null);
    setBusy(true);
    try {
      const res = await smartGuardApi.submitDispute({
        report_id: d.reportId.trim(),
        applicant_name: d.name.trim(),
        applicant_phone: normalizePhone(d.phone.trim()),
        citizen_id: d.citizenId.replace(/\s/g, ""),
        reason: d.reason.trim(),
      });
      setDone({ id: res.dispute_id, deadline: formatDeadline(res.deadline_at) });
      setD(EMPTY);
    } catch (err) {
      setFailure(apiErrorMessage(err, "Gửi khiếu nại không thành công. Thử lại sau ít phút."));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <section className="rp-card frost rp-done" role="status">
        <h2 className="rp-head">Đã nhận khiếu nại</h2>
        <p className="vf-muted">
          Mã khiếu nại <b className="rp-code">{done.id}</b>.{done.deadline && <> Hạn xử lý trước {done.deadline}.</>}
        </p>
        <button type="button" className="rp-back" onClick={() => setDone(null)}>
          Gửi khiếu nại khác
        </button>
      </section>
    );
  }

  const text = (k: DisputeField, label: string, extra: Record<string, unknown> = {}, hint?: string) => (
    <Field id={`dp-${k}`} label={label} error={errors[k]} hint={hint}>
      {(a) => <input {...a} {...extra} className="vf-field" value={d[k]} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );

  return (
    <form className="rp-card frost" onSubmit={submit} noValidate aria-busy={busy}>
      <h2 className="rp-head">Khiếu nại gỡ nhãn cảnh báo</h2>
      <p className="vf-muted">Dành cho chủ tài khoản hoặc số điện thoại bị gắn nhãn nhầm. Hồ sơ được xử lý trong 48 giờ làm việc.</p>
      {text("reportId", "Mã báo cáo bị khiếu nại", { placeholder: "rep_xxxxxxxx", autoComplete: "off" })}
      <div className="rp-grid">
        {text("name", "Họ và tên chủ tài khoản", { autoComplete: "name" })}
        {text("phone", "Số điện thoại liên hệ", { inputMode: "tel", autoComplete: "tel" })}
      </div>
      {text(
        "citizenId",
        "Số CCCD",
        { inputMode: "numeric", autoComplete: "off", maxLength: 15 },
        "Hệ thống chỉ lưu mã băm SHA-256 của số CCCD, không lưu số gốc.",
      )}
      <Field id="dp-reason" label="Lý do khiếu nại" error={errors.reason}>
        {(a) => (
          <textarea
            {...a}
            className="vf-field"
            rows={4}
            value={d.reason}
            onChange={(e) => set("reason", e.target.value)}
            placeholder="Giải thích giao dịch hợp pháp, kèm thông tin đối chiếu nếu có"
          />
        )}
      </Field>
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy} data-drop>
          {busy ? "Đang gửi…" : "Gửi khiếu nại"}
        </button>
      </div>
    </form>
  );
}
