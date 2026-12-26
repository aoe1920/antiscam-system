"use client";

import { useState, type FormEvent } from "react";
import Field from "@/components/ui/Field";
import { normalizePhone } from "@/lib/verifyInput";
import { RELATIONSHIPS, validateInvite, type FamilyLinks, type InviteDraft, type InviteErrors } from "@/lib/family";

interface Props {
  myPhone: string;
  links: FamilyLinks;
  onInvite: (guardianPhone: string, relationship: string) => Promise<boolean>;
}

const EMPTY: InviteDraft = { phone: "", relationship: "" };

export default function InviteForm({ myPhone, links, onInvite }: Props) {
  const [d, setD] = useState<InviteDraft>(EMPTY);
  const [errors, setErrors] = useState<InviteErrors>({});
  const [busy, setBusy] = useState(false);

  const set = (k: keyof InviteDraft, v: string) => {
    setD((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e = validateInvite(d, myPhone, links);
    if (e.phone || e.relationship) {
      setErrors(e);
      document.getElementById(e.phone ? "fm-phone" : "fm-rel")?.focus();
      return;
    }
    setBusy(true);
    try {
      if (await onInvite(normalizePhone(d.phone.trim()), d.relationship.trim())) setD(EMPTY);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="fm-invite" onSubmit={submit} noValidate aria-busy={busy} aria-labelledby="fm-invite-title">
      <h3 id="fm-invite-title" className="fm-h3">
        Mời người thân bảo hộ
      </h3>
      <Field id="fm-phone" label="Số điện thoại người thân" error={errors.phone}>
        {(a) => (
          <input
            {...a}
            className="vf-field"
            inputMode="tel"
            autoComplete="off"
            placeholder="Ví dụ 0987 654 321"
            value={d.phone}
            onChange={(e) => set("phone", e.target.value)}
          />
        )}
      </Field>
      <div className="fm-rels" role="group" aria-label="Chọn nhanh mối quan hệ">
        {RELATIONSHIPS.map((r) => (
          <button key={r} type="button" className="fm-chip" aria-pressed={d.relationship === r} onClick={() => set("relationship", r)}>
            {r}
          </button>
        ))}
      </div>
      <Field id="fm-rel" label="Người này là gì của bạn" error={errors.relationship}>
        {(a) => (
          <input
            {...a}
            className="vf-field"
            maxLength={60}
            autoComplete="off"
            placeholder="Chọn ở trên hoặc tự nhập"
            value={d.relationship}
            onChange={(e) => set("relationship", e.target.value)}
          />
        )}
      </Field>
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy} data-drop>
          {busy ? "Đang gửi…" : "Gửi lời mời"}
        </button>
      </div>
    </form>
  );
}
