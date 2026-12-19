"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { isAxiosError } from "axios";
import Field from "@/components/ui/Field";
import Segmented from "@/components/ui/Segmented";
import { authApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import {
  PASSWORD_MIN,
  clearSession,
  safeNext,
  saveSession,
  validateLogin,
  validateRegister,
  type RegisterDraft,
  type RegisterField,
} from "@/lib/auth";
import type { Errors } from "@/lib/reportForm";
import { useSession } from "@/lib/useSession";
import { normalizePhone } from "@/lib/verifyInput";

type Mode = "login" | "register";
const MODES: { id: Mode; label: string }[] = [
  { id: "login", label: "Đăng nhập" },
  { id: "register", label: "Đăng ký" },
];
const ORDER: Record<Mode, RegisterField[]> = {
  login: ["phone", "password"],
  register: ["fullName", "phone", "email", "password", "confirm"],
};
const EMPTY: RegisterDraft = { fullName: "", phone: "", email: "", password: "", confirm: "" };

/** Lỗi không đến từ axios nghĩa là máy chủ trả về thiếu dữ liệu phiên. */
const failText = (err: unknown, fallback: string) =>
  isAxiosError(err) ? apiErrorMessage(err, fallback) : "Máy chủ trả dữ liệu đăng nhập không đầy đủ. Thử lại sau ít phút.";

function LoginScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const next = safeNext(params.get("next"));
  const session = useSession();

  const [mode, setMode] = useState<Mode>(params.get("mode") === "register" ? "register" : "login");
  const [d, setD] = useState<RegisterDraft>(EMPTY);
  const [errors, setErrors] = useState<Errors<RegisterField>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);

  const set = (k: RegisterField, v: string) => {
    setD((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setErrors({});
    setFailure(null);
    setNotice(null);
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e: Errors<RegisterField> = mode === "login" ? validateLogin(d) : validateRegister(d);
    const first = ORDER[mode].find((k) => e[k]);
    if (first) {
      setErrors(e);
      document.getElementById(`au-${first}`)?.focus();
      return;
    }
    setErrors({});
    setFailure(null);
    setNotice(null);
    setBusy(true);
    const phone = normalizePhone(d.phone.trim());
    let registered = false;
    try {
      if (mode === "register") {
        const email = d.email.trim();
        await authApi.register({ full_name: d.fullName.trim(), phone, password: d.password, ...(email ? { email } : {}) });
        registered = true;
      }
      saveSession(await authApi.login(phone, d.password));
      router.replace(next);
    } catch (err) {
      if (registered) {
        setMode("login");
        setD({ ...EMPTY, phone: d.phone });
        setNotice("Đã tạo tài khoản. Hãy đăng nhập để tiếp tục.");
      } else {
        const fallback = mode === "login" ? "Đăng nhập không thành công. Thử lại sau ít phút." : "Đăng ký không thành công. Thử lại sau ít phút.";
        setFailure(failText(err, fallback));
      }
    } finally {
      setBusy(false);
    }
  };

  if (session) {
    return (
      <section className="rp-card frost au-card" role="status">
        <h1 className="rp-head">Bạn đã đăng nhập</h1>
        <p className="vf-muted">
          Tài khoản <b>{session.user.full_name || session.user.phone}</b> ({session.user.phone}).
        </p>
        <div className="vf-actions">
          <button type="button" className="rp-back" onClick={clearSession}>
            Đăng xuất
          </button>
          <Link href={next} className="vf-go" data-drop>
            Tiếp tục
          </Link>
        </div>
      </section>
    );
  }

  const input = (k: RegisterField, label: string, extra: Record<string, unknown> = {}, hint?: string) => (
    <Field id={`au-${k}`} label={label} error={errors[k]} hint={hint}>
      {(a) => <input {...a} {...extra} className="vf-field" value={d[k]} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );
  const pwType = reveal ? "text" : "password";
  const isReg = mode === "register";

  return (
    <form className="rp-card frost au-card" onSubmit={submit} noValidate aria-busy={busy}>
      <h1 className="rp-head">{isReg ? "Tạo tài khoản SmartGuard" : "Đăng nhập SmartGuard"}</h1>
      <Segmented options={MODES} value={mode} onChange={switchMode} label="Chế độ" disabled={busy} />
      {notice && (
        <p className="vf-muted" role="status">
          {notice}
        </p>
      )}
      {isReg && input("fullName", "Họ và tên", { autoComplete: "name" })}
      {input("phone", "Số điện thoại", { inputMode: "tel", autoComplete: "tel" })}
      {isReg && input("email", "Email (không bắt buộc)", { type: "email", autoComplete: "email" })}
      {input(
        "password",
        "Mật khẩu",
        { type: pwType, autoComplete: isReg ? "new-password" : "current-password" },
        isReg ? `Ít nhất ${PASSWORD_MIN} ký tự.` : undefined,
      )}
      {isReg && input("confirm", "Nhập lại mật khẩu", { type: pwType, autoComplete: "new-password" })}
      <label className="rp-agree">
        <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} />
        Hiện mật khẩu
      </label>
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy} data-drop>
          {busy ? "Đang xử lý…" : isReg ? "Đăng ký" : "Đăng nhập"}
        </button>
      </div>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="vf-stage">
      <Suspense fallback={null}>
        <LoginScreen />
      </Suspense>
    </div>
  );
}
