"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { isAxiosError } from "axios";
import { MorphIcon, type IconNode } from "morphicons/react";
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
import { formatAccountIdentifier } from "@/lib/phone";
import type { Errors } from "@/lib/reportForm";
import { useSession } from "@/lib/useSession";
import { normalizePhone } from "@/lib/verifyInput";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            ux_mode?: "popup" | "redirect";
          }) => void;
          prompt: (cb?: (n: { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean }) => void) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const EYE_ICON: IconNode = [
  ["path", { d: "M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" }],
  ["circle", { cx: "12", cy: "12", r: "3" }],
];

const EYE_OFF_ICON: IconNode = [
  ["path", { d: "M9.88 9.88a3 3 0 1 0 4.24 4.24" }],
  ["path", { d: "M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" }],
  ["path", { d: "M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" }],
  ["line", { x1: "2", x2: "22", y1: "2", y2: "22" }],
];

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
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    () => process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || null,
  );
  const googleHostRef = useRef<HTMLDivElement | null>(null);

  const handleGoogleCredential = useCallback(
    async (credential?: string) => {
      if (!credential || !authApi.loginWithGoogle) return;
      setFailure(null);
      setNotice(null);
      setBusy(true);
      try {
        saveSession(await authApi.loginWithGoogle(credential));
        router.replace(next);
      } catch (err) {
        setFailure(failText(err, "Đăng nhập Google không thành công. Thử lại sau ít phút."));
      } finally {
        setBusy(false);
      }
    },
    [next, router],
  );

  useEffect(() => {
    if (googleClientId || typeof authApi.oauthConfig !== "function") return;
    let alive = true;
    authApi
      .oauthConfig()
      .then((cfg) => {
        if (alive && cfg?.google_client_id) setGoogleClientId(cfg.google_client_id);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [googleClientId]);

  useEffect(() => {
    if (!googleClientId || typeof window === "undefined") return;
    const mountGsi = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi) return;
      gsi.initialize({
        client_id: googleClientId,
        callback: (res) => void handleGoogleCredential(res.credential),
        ux_mode: "popup",
      });
      if (googleHostRef.current) {
        const btnWidth = Math.min(392, Math.max(240, googleHostRef.current.clientWidth || 392));
        googleHostRef.current.innerHTML = "";
        gsi.renderButton(googleHostRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          locale: "vi",
          width: btnWidth,
        });
      }
    };
    if (window.google?.accounts?.id) {
      mountGsi();
      return;
    }
    const existing = document.getElementById("sg-gsi-script") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", mountGsi);
      return () => existing.removeEventListener("load", mountGsi);
    }
    const script = document.createElement("script");
    script.id = "sg-gsi-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.addEventListener("load", mountGsi);
    document.head.appendChild(script);
    return () => script.removeEventListener("load", mountGsi);
  }, [googleClientId, handleGoogleCredential]);

  const triggerGoogleFallback = () => {
    setFailure(null);
    const gsi = typeof window !== "undefined" ? window.google?.accounts?.id : undefined;
    if (googleClientId && gsi) {
      gsi.prompt((n) => {
        if (n.isNotDisplayed?.() || n.isSkippedMoment?.()) {
          setNotice("Trình duyệt đang chặn cửa sổ bật lên của Google. Hãy cho phép popup hoặc đăng nhập bằng số điện thoại.");
        }
      });
      return;
    }
    setNotice("Cổng đăng nhập Google đang chờ cấu hình GOOGLE_CLIENT_ID trên máy chủ. Bạn có thể đăng nhập bằng số điện thoại bên dưới.");
  };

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
    const accountId = formatAccountIdentifier(session.user.phone, session.user.email);
    return (
      <section className="rp-card frost au-card" role="status">
        <h1 className="rp-head">Bạn đã đăng nhập</h1>
        <p className="vf-muted">
          Tài khoản <b>{session.user.full_name || accountId}</b> ({accountId}).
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

  const passwordInput = (k: "password" | "confirm", label: string, toggleLabel: string, autoComplete: string, hint?: string) => (
    <Field id={`au-${k}`} label={label} error={errors[k]} hint={hint}>
      {(a) => (
        <div className="vf-pw-wrap">
          <input
            {...a}
            type={pwType}
            autoComplete={autoComplete}
            className="vf-field vf-field-pw"
            value={d[k]}
            onChange={(e) => set(k, e.target.value)}
          />
          <button
            type="button"
            className="vf-pw-btn"
            onClick={() => setReveal((r) => !r)}
            aria-label={toggleLabel}
            aria-pressed={reveal}
            disabled={busy}
          >
            <MorphIcon
              icon={reveal ? EYE_OFF_ICON : EYE_ICON}
              size={19}
              strokeWidth={2}
              spring="snappy"
              reducedMotion="user"
            />
          </button>
        </div>
      )}
    </Field>
  );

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
      {passwordInput(
        "password",
        "Mật khẩu",
        "Hiện mật khẩu",
        isReg ? "new-password" : "current-password",
        isReg ? `Ít nhất ${PASSWORD_MIN} ký tự.` : undefined,
      )}
      {isReg && passwordInput("confirm", "Nhập lại mật khẩu", "Hiện mật khẩu nhập lại", "new-password")}
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      <div className="vf-actions au-actions">
        <button type="submit" className="vf-go au-submit" disabled={busy} data-drop>
          {busy ? "Đang xử lý…" : isReg ? "Đăng ký" : "Đăng nhập"}
        </button>
      </div>
      <div className="au-divider" aria-hidden="true">
        <span>hoặc</span>
      </div>
      {googleClientId ? (
        <div ref={googleHostRef} className="au-google-host" />
      ) : (
        <button type="button" className="au-google-btn" onClick={triggerGoogleFallback} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          Tiếp tục với Google
        </button>
      )}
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
