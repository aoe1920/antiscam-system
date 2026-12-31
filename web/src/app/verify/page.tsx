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
import { classifyQr } from "@/lib/qrClassify";
import { GROUP_INVITE_RISK, RISK } from "@/lib/risk";
import { useSession } from "@/lib/useSession";
import { MODES, POST_MAX, checkInput, parseMode, type VerifyMode } from "@/lib/verifyInput";
import { fromImageVerification, fromVerification, fromVietQR, type ResultView } from "@/lib/verifyResult";
import { DEFAULT_SCORING_CONFIG, type ScoringConfig } from "@/lib/scoringConfig";

const PLACEHOLDER: Record<VerifyMode, string> = {
  post: "Ví dụ: Cho thuê phòng Q10 giá rẻ, chuyển cọc giữ phòng ngay vào STK…",
  phone: "0987 654 321",
  bank: "1029 3847 56",
  qr: "Mã VietQR, đường dẫn hoặc nội dung trong mã QR…",
};

const EMPTY_DRAFTS: Record<VerifyMode, string> = { post: "", phone: "", bank: "", qr: "" };

function VerifyScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const mode = parseMode(params.get("type"));

  const [drafts, setDrafts] = useState(EMPTY_DRAFTS);
  const [file, setFile] = useState<File | null>(null);
  const [ocrActive, setOcrActive] = useState(false);
  const [unsupportedQr, setUnsupportedQr] = useState<{ reason: string } | null>(null);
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
    setUnsupportedQr(null);
    setOcrActive(false);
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
    setUnsupportedQr(null);
    setGraph({ state: "none" });
  };

  const clearFile = () => {
    setFile(null);
    setOcrActive(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const id = ++req.current;
    setError(null);
    setNote(null);
    setUnsupportedQr(null);

    let raw = drafts[mode];
    const useQrImage = mode === "qr" && !raw.trim() && Boolean(file);
    const usePostImage = mode === "post" && Boolean(file);
    const postImageOnly = usePostImage && !raw.trim();
    if (!useQrImage && !postImageOnly) {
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
        if (useQrImage && file) {
          const decoded = await smartGuardApi.decodeQrImage(file);
          if (id !== req.current) return;
          raw = decoded ?? "";
          if (!raw.trim()) {
            failWith("Ảnh này không chứa mã QR đọc được.");
            return;
          }
        }
        const classified = classifyQr(raw);
        if (classified.kind === "unsupported") {
          setResult(null);
          setGraph({ state: "none" });
          setUnsupportedQr({ reason: classified.reason ?? "Loại mã QR này chưa được hỗ trợ." });
          return;
        }
        if (classified.kind === "vietqr") {
          const [qrRes, cfg] = await Promise.all([smartGuardApi.verifyVietQR(classified.value), cfgPromise]);
          if (id !== req.current) return;
          setScoringConfig(cfg);
          view = fromVietQR(qrRes, cfg);
        } else if (classified.kind === "group_invite" || classified.kind === "link") {
          const [urlRes, cfg] = await Promise.all([smartGuardApi.verifyUrl(classified.value), cfgPromise]);
          if (id !== req.current) return;
          setScoringConfig(cfg);
          const verdict = toLinkVerdict(classified.value, urlRes, cfg.thresholds);
          if (verdict) {
            view = withLinkVerdict(classified.value, verdict, null, cfg.thresholds);
          } else {
            view = {
              risk: RISK.CAUTION,
              score: null,
              isWhitelisted: false,
              subject: classified.value,
              message: "Chưa kiểm tra được đường dẫn trong mã QR. Đừng mở link nếu chưa chắc người gửi là ai.",
              tactics: [],
              penalties: null,
              scoreExplanation: null,
              whatIf: [],
              entities: [{ label: "Đường dẫn", values: [classified.value] }],
              phoneMeta: null,
              qr: null,
              graphKey: null,
              graphPath: null,
              graphNote: null,
              graphDepth: 0,
              sos: false,
              reportHref: null,
            };
          }
          if (classified.kind === "group_invite") {
            const softened = view.risk.level === "SAFE";
            view = {
              ...view,
              ...(softened
                ? {
                    risk: GROUP_INVITE_RISK,
                    score: null,
                    isWhitelisted: false,
                    message: classified.warning ?? view.message,
                  }
                : null),
              qrWarning: classified.warning ?? null,
            };
          }
        } else {
          const [postRes, cfg] = await Promise.all([smartGuardApi.verifyPost({ content: classified.value }), cfgPromise]);
          if (id !== req.current) return;
          setScoringConfig(cfg);
          view = fromVerification(postRes, cfg);
        }
      } else if (mode === "post" && usePostImage && file) {
        const edited = raw.trim();
        const [imgRes, cfg] = await Promise.all([smartGuardApi.verifyImage(file, edited || undefined), cfgPromise]);
        if (id !== req.current) return;
        setScoringConfig(cfg);
        view = fromImageVerification(imgRes, cfg);
        if (!edited && view.ocrText) {
          setDrafts((d) => ({ ...d, post: view.ocrText! }));
          setOcrActive(true);
        } else if (edited && ocrActive) {
          setOcrActive(true);
        }
      } else if (mode === "post") {
        const link = asLink(raw);
        const [post, url, cfg] = await Promise.all([
          smartGuardApi.verifyPost({ content: link ?? raw.trim(), image_hashes: [] }).then(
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
      const histInput =
        mode === "post" && !raw.trim()
          ? view.ocrText || (view.imageMatch?.isDuplicate ? "Ảnh trùng kho lừa đảo" : view.unreadable ? "Ảnh chưa đọc được" : "Ảnh đã gửi")
          : raw;
      if (!owner) addLocalHistory(entryFromResult(mode, histInput, view));
      const sender = owner ? currentUserKey() : undefined;
      if (view.sos && sender && /^0\d{9,10}$/.test(sender)) {
        alertFamily(sender, mode, histInput, view).then((msg) => {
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
        {mode === "post" && ocrActive && (
          <p className="vf-ocr-note" role="status">
            Chữ đọc từ ảnh — sửa nếu chưa đúng rồi bấm Kiểm tra lại.
          </p>
        )}
        {mode === "post" || mode === "qr" ? (
          <textarea {...fieldProps} rows={mode === "post" ? 5 : 3} maxLength={mode === "post" ? POST_MAX + 1 : undefined} />
        ) : (
          <input {...fieldProps} type="text" inputMode={mode === "phone" ? "tel" : "numeric"} />
        )}

        <div className="vf-actions">
          {(mode === "post" || mode === "qr") && (
            <div className="vf-file-wrap">
              <label className="vf-file">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setOcrActive(false);
                    setError(null);
                  }}
                  aria-label={mode === "qr" ? "Chọn ảnh mã QR" : "Chọn ảnh trong bài đăng (không bắt buộc)"}
                />
                <span>{file ? file.name : mode === "qr" ? "Hoặc chọn ảnh QR" : "Thêm ảnh (không bắt buộc)"}</span>
              </label>
              {file && (
                <button type="button" className="vf-file-clear" onClick={clearFile}>
                  Bỏ ảnh
                </button>
              )}
            </div>
          )}
          {mode === "qr" && <QrCamera onScan={scanned} onFail={setNote} />}
          <button type="submit" className="vf-go" disabled={busy} data-drop>
            {busy ? "Đang kiểm tra…" : mode === "post" && ocrActive ? "Kiểm tra lại" : "Kiểm tra"}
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

      {unsupportedQr && (
        <section className="vf-unsupported frost" role="status" aria-labelledby="vf-unsupported-title">
          <h2 id="vf-unsupported-title" className="vf-unsupported-title">
            Chưa hỗ trợ loại mã QR này
          </h2>
          <p className="vf-unsupported-body">{unsupportedQr.reason}</p>
          <p className="vf-muted">
            SmartGuard kiểm tra được mã VietQR chuyển tiền, đường dẫn trang web, lời mời nhóm và nội dung chữ thường.
          </p>
        </section>
      )}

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
