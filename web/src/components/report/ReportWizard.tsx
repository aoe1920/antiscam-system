"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, CircleCheck } from "lucide-react";
import LocationPicker from "@/components/area/LocationPicker";
import Field from "@/components/ui/Field";
import Segmented from "@/components/ui/Segmented";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { formatPhone, formatPhoneAsTyped } from "@/lib/phone";
import { describePlace } from "@/lib/places";
import {
  DESC_MAX,
  INCIDENTS,
  TARGETS,
  emptyReport,
  normalizeTarget,
  validateReportStep,
  type Errors,
  type ReportDraft,
  type ReportField,
  type TargetType,
} from "@/lib/reportForm";

const STEPS = ["Đối tượng", "Sự việc", "Bằng chứng"];
const FIELD_ORDER: ReportField[] = ["targetValue", "incident", "description", "evidence", "agreed"];
const FIELD_ID: Record<ReportField, string> = {
  targetValue: "rp-target",
  incident: "rp-incident-0",
  description: "rp-desc",
  evidence: "rp-evidence",
  agreed: "rp-agree",
};

const TARGET_HINT_PLACEHOLDER: Record<TargetType, string> = {
  bank_account: "Ví dụ: 1903 8129 4010 18",
  phone_number: "Ví dụ: 0365 862 273",
  domain: "Ví dụ: vietcombank-xacthuc.com",
  social_profile: "Ví dụ: https://facebook.com/tai.khoan.la",
};

interface Props {
  initialType?: TargetType;
  initialValue?: string;
}

export default function ReportWizard({ initialType, initialValue }: Props) {
  const [draft, setDraft] = useState<ReportDraft>(() => emptyReport(initialType, initialValue));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors<ReportField>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string } | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => {
    if (!draft.evidence || typeof URL.createObjectURL !== "function") return null;
    return URL.createObjectURL(draft.evidence);
  }, [draft.evidence]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headRef.current?.focus();
  }, [step, done]);

  const set = <K extends keyof ReportDraft>(k: K, v: ReportDraft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setErrors((e) => {
      const key = (k === "targetType" ? "targetValue" : k) as ReportField;
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  };

  const showErrors = (e: Errors<ReportField>) => {
    setErrors(e);
    const first = FIELD_ORDER.find((f) => e[f]);
    if (first) requestAnimationFrame(() => document.getElementById(FIELD_ID[first])?.focus());
  };

  const next = () => {
    const e = validateReportStep(step, draft);
    if (Object.keys(e).length) return showErrors(e);
    setErrors({});
    setStep((s) => s + 1);
  };

  const back = () => {
    setErrors({});
    setFailure(null);
    setStep((s) => Math.max(0, s - 1));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (step < 2) return next();
    if (busy) return;

    for (const s of [0, 1, 2]) {
      const e = validateReportStep(s, draft);
      if (Object.keys(e).length) {
        setStep(s);
        return showErrors(e);
      }
    }
    setBusy(true);
    setFailure(null);
    try {
      const res = await smartGuardApi.submitReport({
        entity_type: draft.targetType,
        entity_value: normalizeTarget(draft.targetType, draft.targetValue) as string,
        incident_type: draft.incident as string,
        description: draft.description.trim(),
        evidence: draft.evidence as File,
        ...(draft.place && { place: draft.place }),
      });
      setDone({ id: res.report_id });
    } catch (err) {
      setFailure(apiErrorMessage(err, "Gửi tố cáo không thành công, dữ liệu bạn nhập vẫn còn. Thử lại sau ít phút."));
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setDraft(emptyReport());
    setStep(0);
    setDone(null);
    setErrors({});
  };

  if (done) {
    return (
      <section className="rp-card frost rp-done" aria-labelledby="rp-done-title">
        <CircleCheck size={40} aria-hidden="true" className="rp-done-ico" />
        <h2 id="rp-done-title" ref={headRef} tabIndex={-1} className="rp-head">
          Đã nhận tố cáo
        </h2>
        <p className="vf-muted">
          Mã hồ sơ <b className="rp-code">{done.id}</b>. Kiểm duyệt viên sẽ đối chiếu biên lai trước khi gắn nhãn cảnh báo.
        </p>
        <button type="button" className="vf-go" onClick={restart} data-drop>
          Gửi tố cáo khác
        </button>
      </section>
    );
  }

  const target = TARGETS.find((t) => t.id === draft.targetType)!;
  const incident = INCIDENTS.find((i) => i.id === draft.incident);

  return (
    <form className="rp-card frost" onSubmit={submit} noValidate aria-busy={busy}>
      <ol className="rp-steps" aria-label="Các bước tố cáo">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} data-state={i < step ? "done" : i === step ? "now" : "todo"}>
            <span className="rp-num" aria-hidden="true">
              {i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>

      <h2 ref={headRef} tabIndex={-1} className="rp-head">
        Bước {step + 1}/3: {STEPS[step]}
      </h2>

      {step === 0 && (
        <>
          <Segmented options={TARGETS} value={draft.targetType} onChange={(v) => set("targetType", v)} label="Loại đối tượng" />
          <Field id="rp-target" label={target.placeholder} error={errors.targetValue}>
            {(a) => (
              <input
                {...a}
                className="vf-field"
                placeholder={TARGET_HINT_PLACEHOLDER[draft.targetType]}
                inputMode={draft.targetType === "phone_number" ? "tel" : draft.targetType === "bank_account" ? "numeric" : "text"}
                value={draft.targetValue}
                onChange={(e) => {
                  const raw = e.target.value;
                  const val = draft.targetType === "phone_number" && !/[a-zA-Z]/.test(raw) ? formatPhoneAsTyped(raw) : raw;
                  set("targetValue", val);
                }}
                autoComplete="off"
              />
            )}
          </Field>
        </>
      )}

      {step === 1 && (
        <>
          <fieldset className="rp-incidents" aria-describedby={errors.incident ? "rp-incident-err" : undefined}>
            <legend className="vf-label">Loại lừa đảo</legend>
            {INCIDENTS.map((it, i) => (
              <label key={it.id} className="rp-opt" data-on={draft.incident === it.id || undefined}>
                <input
                  id={`rp-incident-${i}`}
                  type="radio"
                  name="incident"
                  value={it.id}
                  checked={draft.incident === it.id}
                  onChange={() => set("incident", it.id)}
                />
                <span>
                  <b>{it.label}</b>
                  <small>{it.hint}</small>
                </span>
              </label>
            ))}
            {errors.incident && (
              <p id="rp-incident-err" className="vf-err">
                {errors.incident}
              </p>
            )}
          </fieldset>
          <Field
            id="rp-desc"
            label="Diễn biến sự việc"
            hint={`${draft.description.trim().length}/${DESC_MAX.toLocaleString("vi-VN")} ký tự`}
            error={errors.description}
          >
            {(a) => (
              <textarea
                {...a}
                className="vf-field"
                rows={5}
                value={draft.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Bạn gặp đối tượng ở đâu, đã chuyển bao nhiêu, đối tượng nói gì…"
              />
            )}
          </Field>
          <fieldset className="rp-place" aria-describedby="rp-place-hint">
            <legend className="rp-place-title">Nơi xảy ra (không bắt buộc)</legend>
            <p id="rp-place-hint" className="vf-muted">
              Nếu tố cáo được duyệt, người ở gần đó sẽ nhận được cảnh báo. Họ chỉ thấy khu vực gần đúng.
            </p>
            <LocationPicker value={draft.place} onChange={(at) => set("place", at)} />
          </fieldset>
        </>
      )}

      {step === 2 && (
        <>
          <Field id="rp-evidence" label="Ảnh biên lai chuyển khoản (bắt buộc, PNG hoặc JPG, tối đa 5 MB)" error={errors.evidence}>
            {(a) => (
              <label className="vf-file rp-file">
                <input
                  {...a}
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => set("evidence", e.target.files?.[0] ?? null)}
                />
                <span>{draft.evidence ? draft.evidence.name : "Chọn ảnh biên lai"}</span>
              </label>
            )}
          </Field>
          {preview && (
            <Image src={preview} alt="Xem trước ảnh biên lai" width={640} height={400} unoptimized className="rp-preview" />
          )}

          <dl className="rp-summary" aria-label="Tóm tắt">
            <dt>Đối tượng</dt>
            <dd>
              {target.label}:{" "}
              {draft.targetType === "phone_number"
                ? formatPhone(normalizeTarget(draft.targetType, draft.targetValue) ?? draft.targetValue)
                : (normalizeTarget(draft.targetType, draft.targetValue) ?? draft.targetValue)}
            </dd>
            <dt>Loại</dt>
            <dd>{incident?.label ?? "—"}</dd>
            <dt>Nơi xảy ra</dt>
            <dd>{draft.place ? describePlace(draft.place) : "Không ghi"}</dd>
          </dl>

          <label className="rp-agree">
            <input
              id="rp-agree"
              type="checkbox"
              checked={draft.agreed}
              onChange={(e) => set("agreed", e.target.checked)}
              aria-invalid={errors.agreed ? true : undefined}
              aria-describedby={errors.agreed ? "rp-agree-err" : undefined}
            />
            <span>Tôi cam kết thông tin trên là đúng sự thật và chịu trách nhiệm nếu tố cáo sai.</span>
          </label>
          {errors.agreed && (
            <p id="rp-agree-err" className="vf-err">
              {errors.agreed}
            </p>
          )}
        </>
      )}

      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}

      <div className="vf-actions">
        {step > 0 && (
          <button type="button" className="rp-back" onClick={back} disabled={busy}>
            <ArrowLeft size={16} aria-hidden="true" />
            Quay lại
          </button>
        )}
        <button type="submit" className="vf-go" disabled={busy} data-drop>
          {step < 2 ? "Tiếp tục" : busy ? "Đang gửi…" : "Gửi tố cáo"}
          {step < 2 && <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}
