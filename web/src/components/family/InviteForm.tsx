"use client";

import { useState, type FormEvent } from "react";
import Field from "@/components/ui/Field";
import { normalizePhone } from "@/lib/verifyInput";
import { validateInvite, type Family } from "@/lib/family";

interface Props {
  myPhone: string;
  family: Family | null;
  onInvite: (phone: string) => Promise<string | null>;
  onCancel?: () => void;
}

export default function InviteForm({ myPhone, family, onInvite, onCancel }: Props) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e = validateInvite(phone, myPhone, family);
    if (e) {
      setError(e);
      document.getElementById("fm-phone")?.focus();
      return;
    }
    setBusy(true);
    try {
      const failed = await onInvite(normalizePhone(phone.trim()));
      if (failed) {
        setError(failed);
        document.getElementById("fm-phone")?.focus();
      } else {
        setPhone("");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="fm-invite" onSubmit={submit} noValidate aria-busy={busy} aria-labelledby="fm-invite-title">
      <h3 id="fm-invite-title" className="fm-h3">
        {family ? "Mời thêm người thân" : "Tạo gia đình"}
      </h3>
      <Field id="fm-phone" label="Số điện thoại người thân" error={error ?? undefined}>
        {(a) => (
          <input
            {...a}
            className="vf-field"
            inputMode="tel"
            autoComplete="off"
            autoFocus={!!onCancel}
            placeholder="Ví dụ 0987 654 321"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (error) setError(null);
            }}
          />
        )}
      </Field>
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy} data-drop>
          {busy ? "Đang gửi…" : "Gửi lời mời"}
        </button>
        {onCancel && (
          <button type="button" className="fm-btn" onClick={onCancel}>
            Thôi
          </button>
        )}
      </div>
    </form>
  );
}
