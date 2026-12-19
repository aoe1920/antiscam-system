"use client";

import { useState, type FormEvent } from "react";
import Field from "@/components/ui/Field";
import Segmented from "@/components/ui/Segmented";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import type { Errors } from "@/lib/reportForm";
import { useSession } from "@/lib/useSession";
import {
  REASON_MAX,
  USER_STATUS,
  USER_STATUS_FIELDS,
  emptyUserStatus,
  minLocal,
  toUserStatusPayload,
  validateUserStatus,
  type UserStatus,
  type UserStatusDraft,
  type UserStatusField,
} from "@/lib/userStatus";

interface Done {
  phone: string;
  status: UserStatus;
  until: string | null;
}

const untilText = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : ` đến ${d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}`;
};

/**
 * Khóa tạm, khóa vĩnh viễn hoặc mở khóa tài khoản theo số điện thoại (FR-5.6).
 * Backend chưa có API liệt kê người dùng nên quản trị viên nhập số điện thoại.
 */
export default function UsersPanel({ onDone }: { onDone: (message: string) => void }) {
  const session = useSession();
  const [d, setD] = useState<UserStatusDraft>(emptyUserStatus);
  const [errors, setErrors] = useState<Errors<UserStatusField>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [recent, setRecent] = useState<Done[]>([]);
  const [now] = useState(() => new Date());

  const set = <K extends keyof UserStatusDraft>(k: K, v: UserStatusDraft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e = validateUserStatus(d, new Date(), session?.user.phone);
    const first = USER_STATUS_FIELDS.find((k) => e[k]);
    if (first) {
      setErrors(e);
      document.getElementById(`us-${first}`)?.focus();
      return;
    }
    setErrors({});
    setFailure(null);
    setBusy(true);
    const { phone, body } = toUserStatusPayload(d);
    try {
      const res = await smartGuardApi.admin.setUserStatus(phone, body);
      const status = (USER_STATUS.find((s) => s.id === res.status)?.id ?? body.status) as UserStatus;
      const until = res.suspended_until ?? body.suspended_until;
      setRecent((r) => [{ phone, status, until }, ...r.filter((x) => x.phone !== phone)].slice(0, 5));
      onDone(`${phone}: ${USER_STATUS.find((s) => s.id === status)?.done}${status === "suspended" ? untilText(until) : ""}.`);
      setD({ ...emptyUserStatus(), status: d.status });
    } catch (err) {
      setFailure(apiErrorMessage(err, "Chưa đổi được trạng thái tài khoản."));
    } finally {
      setBusy(false);
    }
  };

  const action = USER_STATUS.find((s) => s.id === d.status)!;

  return (
    <section className="ad-panel" aria-labelledby="ad-users-title">
      <h2 id="ad-users-title" className="ad-title">
        Khóa và mở khóa tài khoản
      </h2>
      <form className="ad-sheetform" onSubmit={submit} noValidate aria-busy={busy}>
        <Field id="us-phone" label="Số điện thoại tài khoản" error={errors.phone}>
          {(a) => <input {...a} className="vf-field" inputMode="tel" autoComplete="off" value={d.phone} onChange={(e) => set("phone", e.target.value)} />}
        </Field>
        <Segmented options={USER_STATUS} value={d.status} onChange={(v) => set("status", v)} label="Thao tác" disabled={busy} />
        {d.status === "suspended" && (
          <Field id="us-until" label="Khóa đến" error={errors.until} hint="Theo giờ trên máy này. Hạn được ghi vào hồ sơ và nhật ký; đến hạn hãy mở khóa lại cho tài khoản.">
            {(a) => <input {...a} type="datetime-local" className="vf-field" min={minLocal(now)} value={d.until} onChange={(e) => set("until", e.target.value)} />}
          </Field>
        )}
        <Field id="us-reason" label={d.status === "active" ? "Ghi chú (không bắt buộc)" : "Lý do khóa"} error={errors.reason} hint={`Ghi vào nhật ký kiểm toán. Tối đa ${REASON_MAX} ký tự.`}>
          {(a) => <textarea {...a} className="vf-field" rows={3} maxLength={REASON_MAX} value={d.reason} onChange={(e) => set("reason", e.target.value)} />}
        </Field>
        {d.status === "banned" && (
          <div className="fld">
            <label className="rp-agree">
              <input
                id="us-confirmBan"
                type="checkbox"
                checked={d.confirmBan}
                aria-invalid={errors.confirmBan ? true : undefined}
                aria-describedby={errors.confirmBan ? "us-confirmBan-err" : undefined}
                onChange={(e) => set("confirmBan", e.target.checked)}
              />
              Tôi hiểu tài khoản này sẽ không đăng nhập được nữa cho tới khi được mở khóa.
            </label>
            {errors.confirmBan && (
              <p id="us-confirmBan-err" className="vf-err">
                {errors.confirmBan}
              </p>
            )}
          </div>
        )}
        {failure && (
          <p className="vf-err" role="alert">
            {failure}
          </p>
        )}
        <div className="vf-actions">
          <button type="submit" className="vf-go" disabled={busy}>
            {busy ? "Đang lưu…" : action.label}
          </button>
        </div>
      </form>

      {recent.length > 0 && (
        <div>
          <h3 className="vf-label">Vừa thao tác trong phiên này</h3>
          <ul className="ad-recent">
            {recent.map((r) => (
              <li key={r.phone}>
                <span className="ad-num">{r.phone}</span>
                <span>
                  {USER_STATUS.find((s) => s.id === r.status)?.done}
                  {r.status === "suspended" ? untilText(r.until) : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
