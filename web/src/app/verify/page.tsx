"use client";

import { Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import ModeTabs from "@/components/verify/ModeTabs";
import ResultCapsule from "@/components/verify/ResultCapsule";
import ResultDetail, { type GraphState } from "@/components/verify/ResultDetail";
import HistoryList, { type HistoryState } from "@/components/verify/HistoryList";
import PasteButton from "@/components/verify/PasteButton";
import QrCamera from "@/components/verify/QrCamera";
import { addLocalHistory, entryFromResult, readLocalHistory } from "@/lib/localHistory";
import DetailSheet from "@/components/overview/DetailSheet";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { HISTORY_MAX, currentUserKey, smartGuardApi } from "@/lib/api";
import { alertFamily } from "@/lib/familyAlert";
import { searchHistory, type HistorySearch } from "@/lib/historyApi";
import { apiErrorMessage } from "@/lib/apiError";
import { formatPhoneAsTyped } from "@/lib/phone";
import { asLink, toLinkVerdict, withLinkVerdict } from "@/lib/linkCheck";
import { useSession } from "@/lib/useSession";
import { MODES, POST_MAX, checkInput, parseMode, type VerifyMode } from "@/lib/verifyInput";
import { fromVerification, fromVietQR, type ResultView } from "@/lib/verifyResult";
import { DEFAULT_SCORING_CONFIG, type ScoringConfig } from "@/lib/scoringConfig";

const PLACEHOLDER: Record<VerifyMode, string> = {
  post: "Ví dụ: Cho thuê phòng Q10 giá rẻ, chuyển cọc giữ phòng ngay vào STK…",
  phone: "0987 654 321",
  bank: "1029 3847 56",
  qr: "00020101021238…",
};

const EMPTY_DRAFTS: Record<VerifyMode, string> = { post: "", phone: "", bank: "", qr: "" };

function VerifyScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const mode = parseMode(params.get("type"));

  const [drafts, setDrafts] = useState(EMPTY_DRAFTS);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<ResultView | null>(null);
  const [graph, setGraph] = useState<GraphState>({ state: "none" });
  const [scoringConfig, setScoringConfig] = useState<ScoringConfig>(DEFAULT_SCORING_CONFIG);
  const [sheet, setSheet] = useState(false);
  const [history, setHistory] = useState<HistoryState>({ state: "loading" });

  const req = useRef(0);
  const historyReq = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const checkAfterScan = useRef(false);
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const inputId = useId();
  const errId = useId();

  const session = useSession();
  const owner = session ? session.user.user_id : null;

  // A new function for each account, so what was found for the previous one is dropped.
  const onSearch = useMemo<HistorySearch | undefined>(() => (owner ? (query, cursor) => searchHistory(query, cursor) : undefined), [owner]);

  const loadHistory = useCallback(() => {
    const id = ++historyReq.current;
    if (!owner) {
      setHistory({ state: "ready", items: readLocalHistory(), local: true });
      return;
    }
    smartGuardApi
      .fetchHistory(HISTORY_MAX)
      .then((items: unknown) => {
        if (id === historyReq.current) setHistory({ state: "ready", items: Array.isArray(items) ? items : [] });
      })
      .catch(() => {
        if (id === historyReq.current) setHistory((shown) => (shown.state === "ready" ? shown : { state: "error" }));
      });
  }, [owner]);

  const loadScoringConfig = useCallback((): Promise<ScoringConfig> => {
    const fn = smartGuardApi.fetchScoringConfig;
    return typeof fn === "function" ? fn().catch(() => DEFAULT_SCORING_CONFIG) : Promise.resolve(DEFAULT_SCORING_CONFIG);
  }, []);

  useEffect(() => {
    let alive = true;
    if (typeof smartGuardApi.fetchScoringConfig !== "function") return;
    smartGuardApi.fetchScoringConfig().then((cfg) => {
      if (alive) setScoringConfig(cfg);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    setHistory({ state: "loading" });
    loadHistory();
  }, [loadHistory]);
  useAutoRefresh(loadHistory);

  useEffect(() => {
    if (history.state !== "loading" && window.location.hash === "#history") {
      document.getElementById("history")?.scrollIntoView?.({ block: "start" });
    }
  }, [history.state]);

  useEffect(() => {
    if (!checkAfterScan.current) return;
    checkAfterScan.current = false;
    formRef.current?.requestSubmit();
  }, [drafts.qr]);

  useEffect(() => {
    req.current += 1;
    setBusy(false);
    setError(null);
    setNote(null);
    setResult(null);
    setGraph({ state: "none" });
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
  }, [mode]);

  const changeMode = (m: VerifyMode) => {
    if (m === mode) return;
    router.replace(m === "post" ? pathname : `${pathname}?type=${m}`, { scroll: false });
  };

  const loadGraph = async (key: string, id: number) => {
    setGraph({ state: "loading" });
    try {
      const g = await smartGuardApi.fetchEntityGraph(key, 3);
      if (id === req.current) setGraph({ state: "ready", ...g });
    } catch {
      if (id === req.current) setGraph({ state: "error" });
    }
  };

  const failWith = (message: string) => {
    setError(message);
    setResult(null);
    setGraph({ state: "none" });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const id = ++req.current;
    setError(null);
    setNote(null);

    let raw = drafts[mode];
    const useQrImage = mode === "qr" && !raw.trim() && file;
    if (!useQrImage) {
      const checked = checkInput(mode, raw);
      if (!checked.ok) {
        setError(checked.error);
        return;
      }
    }

    setBusy(true);
    try {
      const cfgPromise = loadScoringConfig();
      let view: ResultView;
      if (mode === "qr") {
        if (useQrImage) {
          const decoded = await smartGuardApi.decodeQrImage(file);
          if (id !== req.current) return;
          raw = decoded ?? "";
        }
        const checked = checkInput("qr", raw);
        if (!checked.ok) {
          failWith(useQrImage ? "Ảnh này không chứa mã VietQR." : checked.error);
          return;
        }
        const [qrRes, cfg] = await Promise.all([smartGuardApi.verifyVietQR(checked.value), cfgPromise]);
        if (id !== req.current) return;
        setScoringConfig(cfg);
        view = fromVietQR(qrRes, cfg);
      } else if (mode === "post") {
        const hashes: string[] = [];
        if (file) {
          try {
            const r = await smartGuardApi.verifyImagePhash(file);
            if (r?.calculated_phash) hashes.push(r.calculated_phash);
          } catch {
            if (id === req.current) setNote("Không đọc được ảnh nên chỉ kiểm tra phần chữ.");
          }
        }
        const link = asLink(raw);
        const [post, url, cfg] = await Promise.all([
          smartGuardApi.verifyPost({ content: link ?? raw.trim(), image_hashes: hashes }).then(
            (value) => ({ status: "fulfilled" as const, value }),
            (reason) => ({ status: "rejected" as const, reason }),
          ),
          link
            ? smartGuardApi.verifyUrl(link).then(
                (value) => ({ status: "fulfilled" as const, value }),
                (reason) => ({ status: "rejected" as const, reason }),
              )
            : Promise.resolve(null),
          cfgPromise,
        ]);
        if (id !== req.current) return;
        setScoringConfig(cfg);
        const verdict = link && url && url.status === "fulfilled" ? toLinkVerdict(link, url.value, cfg.thresholds) : null;
        if (post.status === "rejected" && !verdict) throw post.reason;
        const postView = post.status === "fulfilled" ? fromVerification(post.value, cfg) : null;
        if (link && verdict) {
          view = withLinkVerdict(link, verdict, postView, cfg.thresholds);
          if (!postView && !verdict.malicious && id === req.current) setNote("Chưa kiểm tra được phần nội dung nên kết quả có thể chưa đủ. Thử lại sau ít phút.");
        } else {
          view = link ? { ...postView!, subject: link } : postView!;
          if (link && id === req.current) setNote("Chưa kiểm tra riêng được đường dẫn này nên kết quả có thể chưa đủ. Thử lại sau ít phút.");
        }
      } else {
        const checked = checkInput(mode, raw);
        if (!checked.ok) return;
        const [entityRes, cfg] = await Promise.all([
          smartGuardApi.verifyEntity(mode === "phone" ? "phone_number" : "bank_account", checked.value),
          cfgPromise,
        ]);
        if (id !== req.current) return;
        setScoringConfig(cfg);
        view = fromVerification(entityRes, cfg);
      }
      if (id !== req.current) return;
      setResult(view);
      if (!owner) addLocalHistory(entryFromResult(mode, raw, view));
      const sender = owner ? currentUserKey() : undefined;
      if (view.sos && sender && /^0\d{9,10}$/.test(sender)) {
        alertFamily(sender, mode, raw, view).then((msg) => {
          if (id === req.current) setNote(msg);
        });
      }
      loadHistory();
      if (view.graphKey) loadGraph(view.graphKey, id);
      else setGraph({ state: "none" });
    } catch (err) {
      if (id === req.current) failWith(apiErrorMessage(err));
    } finally {
      if (id === req.current) setBusy(false);
    }
  };

  const info = MODES.find((m) => m.id === mode)!;
  const value = drafts[mode];
  const setValue = (v: string) => {
    const formatted = mode === "phone" && !/[a-zA-Z]/.test(v) ? formatPhoneAsTyped(v) : v;
    setDrafts((d) => ({ ...d, [mode]: formatted }));
    if (error) setError(null);
  };
  const pasted = (text: string) => {
    setValue(text);
    setNote(null);
    fieldRef.current?.focus();
  };
  const scanned = (payload: string) => {
    setDrafts((d) => ({ ...d, qr: payload }));
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
    setNote(null);
    setError(null);
    checkAfterScan.current = true;
  };
  const fieldProps = {
    ref: fieldRef,
    id: inputId,
    value,
    onChange: (e: { target: { value: string } }) => setValue(e.target.value),
    placeholder: PLACEHOLDER[mode],
    className: "vf-field",
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errId : undefined,
    autoComplete: "off",
  } as const;

  return (
    <div className="vf-stage">
      <h1 className="sr-only">Kiểm tra lừa đảo</h1>
      <ModeTabs mode={mode} onChange={changeMode} />

      <form ref={formRef} className="vf-form frost" onSubmit={submit} noValidate aria-busy={busy}>
        <div className="vf-labelrow">
          <label htmlFor={inputId} className="vf-label">
            {info.hint}
          </label>
          <PasteButton onPaste={pasted} onFail={setNote} />
        </div>
        {mode === "post" || mode === "qr" ? (
          <textarea {...fieldProps} rows={mode === "post" ? 5 : 3} maxLength={mode === "post" ? POST_MAX + 1 : undefined} />
        ) : (
          <input {...fieldProps} type="text" inputMode={mode === "phone" ? "tel" : "numeric"} />
        )}

        <div className="vf-actions">
          {(mode === "post" || mode === "qr") && (
            <label className="vf-file">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                aria-label={mode === "qr" ? "Chọn ảnh mã QR" : "Chọn ảnh trong bài đăng (không bắt buộc)"}
              />
              <span>{file ? file.name : mode === "qr" ? "Hoặc chọn ảnh QR" : "Thêm ảnh (không bắt buộc)"}</span>
            </label>
          )}
          {mode === "qr" && <QrCamera onScan={scanned} onFail={setNote} />}
          <button type="submit" className="vf-go" disabled={busy} data-drop>
            {busy ? "Đang kiểm tra…" : "Kiểm tra"}
            {!busy && <ArrowRight size={18} aria-hidden="true" />}
          </button>
        </div>

        {error && (
          <p id={errId} className="vf-err" role="alert">
            {error}
          </p>
        )}
        {note && (
          <p className="vf-muted" role="status">
            {note}
          </p>
        )}
      </form>

      {result && <ResultCapsule view={result} onOpenDetail={() => setSheet(true)} thresholds={scoringConfig.thresholds} />}

      <HistoryList history={history} onRetry={loadHistory} onSearch={onSearch} />

      <p className="vf-muted vf-ext hidden sm:block">
        Dùng máy tính? Cài{" "}
        <Link href="/extension" className="vf-link">
          tiện ích SmartGuard
        </Link>{" "}
        để được cảnh báo ngay khi mở trang lừa đảo.
      </p>

      {result && (
        <DetailSheet open={sheet} onClose={() => setSheet(false)} title={result.risk.label} subtitle={result.subject || undefined}>
          <ResultDetail view={result} graph={graph} scoringConfig={scoringConfig} />
        </DetailSheet>
      )}
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={null}>
      <VerifyScreen />
    </Suspense>
  );
}
