"use client";

import { useState, type FormEvent } from "react";
import Field from "@/components/ui/Field";
import Segmented from "@/components/ui/Segmented";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import type { Errors } from "@/lib/reportForm";
import type { UserRow } from "@/lib/users";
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

interface Props {
  user: UserRow;
  onDone: (status: UserStatus, until: string | null) => void;
}

export default function UserStatusForm({ user, onDone }: Props) {
  const locked = user.status !== "active";
  const [d, setD] = useState<UserStatusDraft>(() => emptyUserStatus(locked ? "active" : "suspended"));
  const [errors, setErrors] = useState<Errors<UserStatusField>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  const set = <K extends keyof UserStatusDraft>(k: K, v: UserStatusDraft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e = validateUserStatus(d, new Date());
    const first = USER_STATUS_FIELDS.find((k) => e[k]);
    if (first) {
      setErrors(e);
      document.getElementById(`us-${first}`)?.focus();
      return;
    }
    setErrors({});
    setFailure(null);
    setBusy(true);
    const body = toUserStatusPayload(d);
    try {
      const res = await smartGuardApi.admin.setUserStatus(user.user_id, body);
      onDone(USER_STATUS.find((s) => s.id === res.status)?.id ?? body.status, res.suspended_until ?? body.suspended_until);
    } catch (err) {
      setFailure(apiErrorMessage(err, "Chưa đổi được trạng thái tài khoản."));
      setBusy(false);
    }
  };

  return (
    <form className="ad-sheetform" onSubmit={submit} noValidate aria-busy={busy}>
      <Segmented
        options={USER_STATUS.filter((s) => locked || s.id !== "active")}
        value={d.status}
        onChange={(v) => set("status", v)}
        label="Thao tác"
        disabled={busy}
      />
      {d.status === "suspended" && (
        <Field id="us-until" label="Khóa đến" error={errors.until} hint="Theo giờ trên máy này. Hết hạn, tài khoản tự dùng lại được.">
          {(a) => <input {...a} type="datetime-local" className="vf-field" min={minLocal(now)} value={d.until} onChange={(e) => set("until", e.target.value)} />}
        </Field>
      )}
      <Field
        id="us-reason"
        label={d.status === "active" ? "Ghi chú (không bắt buộc)" : "Lý do khóa"}
        error={errors.reason}
        hint={`Được ghi vào nhật ký. Tối đa ${REASON_MAX} ký tự.`}
      >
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
          {busy ? "Đang lưu…" : USER_STATUS.find((s) => s.id === d.status)?.label}
        </button>
      </div>
    </form>
  );
}
