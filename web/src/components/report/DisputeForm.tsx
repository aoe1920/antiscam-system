"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Field from "@/components/ui/Field";
import PhotoField from "./PhotoField";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { normalizePhone } from "@/lib/verifyInput";
import { checkPhoto, formatDeadline, validateDispute, type DisputeDraft, type DisputeField, type Errors, type PhotoField as Photo } from "@/lib/reportForm";

const EMPTY: DisputeDraft = { reportId: "", name: "", phone: "", citizenId: "", reason: "", front: null, back: null, bank: null };
const ORDER: DisputeField[] = ["reportId", "name", "phone", "citizenId", "front", "back", "bank", "reason"];
type TextField = Exclude<DisputeField, Photo>;

export default function DisputeForm() {
  const [d, setD] = useState<DisputeDraft>(EMPTY);
  const [errors, setErrors] = useState<Errors<DisputeField>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; deadline: string } | null>(null);

  const set = (k: TextField, v: string) => {
    setD((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const setPhoto = (k: Photo, file: File | null) => {
    setD((x) => ({ ...x, [k]: file }));
    setErrors((e) => ({ ...e, [k]: file ? checkPhoto(file) : undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const { front, back, bank } = d;
    const e = validateDispute(d);
    const first = ORDER.find((k) => e[k]);
    if (first || !front || !back) {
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
        front,
        back,
        bank,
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
        <p className="vf-muted">Hãy chụp hoặc ghi lại mã này. Bạn cần mã và số điện thoại vừa nhập để xem kết quả.</p>
        <Link href="/report?tab=track" className="vf-link" scroll={false}>
          Xem kết quả khiếu nại
        </Link>
        <button type="button" className="rp-back" onClick={() => setDone(null)}>
          Gửi khiếu nại khác
        </button>
      </section>
    );
  }

  const text = (k: TextField, label: string, extra: Record<string, unknown> = {}, hint?: string) => (
    <Field id={`dp-${k}`} label={label} error={errors[k]} hint={hint}>
      {(a) => <input {...a} {...extra} className="vf-field" value={d[k]} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );

  return (
    <form className="rp-card rp-card-compact frost" onSubmit={submit} noValidate aria-busy={busy}>
      <h2 className="rp-head">Khiếu nại gỡ nhãn cảnh báo</h2>
      <p className="vf-muted">Dành cho chủ tài khoản hoặc số điện thoại bị gắn nhãn nhầm. Hồ sơ được xử lý trong 48 giờ làm việc.</p>
      {text("reportId", "Mã báo cáo bị khiếu nại", { placeholder: "Nhập mã hồ sơ nhận được khi gửi tố cáo", autoComplete: "off" })}
      <div className="rp-grid">
        {text("name", "Họ và tên chủ tài khoản", { autoComplete: "name" })}
        {text("phone", "Số điện thoại liên hệ", { inputMode: "tel", autoComplete: "tel" })}
      </div>
      {text(
        "citizenId",
        "Số CCCD",
        { inputMode: "numeric", autoComplete: "off", maxLength: 15 },
        "Hệ thống không lưu số này, chỉ giữ một mã rút gọn để đối chiếu.",
      )}
      <div className="rp-grid">
        <PhotoField id="dp-front" label="Ảnh CCCD mặt trước" file={d.front} error={errors.front} onChange={(f) => setPhoto("front", f)} />
        <PhotoField id="dp-back" label="Ảnh CCCD mặt sau" file={d.back} error={errors.back} onChange={(f) => setPhoto("back", f)} />
      </div>
      <PhotoField
        id="dp-bank"
        label="Giấy xác nhận chủ tài khoản của ngân hàng (nếu có)"
        file={d.bank}
        error={errors.bank}
        onChange={(f) => setPhoto("bank", f)}
      />
      <p className="vf-muted">
        Mỗi ảnh là JPG, PNG hoặc WebP, tối đa 5 MB. Chỉ quản trị viên xét hồ sơ xem được ảnh. Ảnh được xóa 30 ngày sau khi có kết quả.
      </p>
      <Field id="dp-reason" label="Lý do khiếu nại" error={errors.reason}>
        {(a) => (
          <textarea
            {...a}
            className="vf-field"
            rows={3}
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
