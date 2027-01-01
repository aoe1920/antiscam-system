"use client";

import { useEffect, useState } from "react";
import { RefreshCw, ScanText } from "lucide-react";
import StatusTag from "./StatusTag";
import { shortTime } from "@/lib/admin";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { RECEIPT_MATCH_META, toReceiptMatch, type ReceiptMatchView } from "@/lib/receiptMatch";

export const ADVISORY_TEXT = "Kết quả chỉ để tham khảo, hệ thống không tự duyệt hay tự từ chối tố cáo.";

type State =
  | { state: "loading" }
  | { state: "busy"; previous: ReceiptMatchView | null }
  | { state: "error"; message: string; previous: ReceiptMatchView | null }
  | { state: "ready"; view: ReceiptMatchView; busyNote?: boolean };

interface Props {
  reportId: string;
  evidenceUrl?: string | null;
}

export default function ReceiptMatchCard({ reportId, evidenceUrl }: Props) {
  const [st, setSt] = useState<State>({ state: "loading" });

  useEffect(() => {
    let active = true;
    setSt({ state: "loading" });
    smartGuardApi.admin
      .receiptCheck(reportId)
      .then((data) => {
        if (!active) return;
        setSt({ state: "ready", view: toReceiptMatch(data) });
      })
      .catch((err) => {
        if (!active) return;
        setSt({ state: "error", message: apiErrorMessage(err, "Chưa tải được kết quả đối chiếu biên lai."), previous: null });
      });
    return () => {
      active = false;
    };
  }, [reportId]);

  const currentView = st.state === "ready" ? st.view : st.state === "busy" || st.state === "error" ? st.previous : null;
  const meta = currentView?.result ? RECEIPT_MATCH_META[currentView.result] : null;
  const busy = st.state === "loading" || st.state === "busy";

  const runCheck = async (again: boolean) => {
    if (busy) return;
    setSt({ state: "busy", previous: currentView });
    try {
      const view = toReceiptMatch(await smartGuardApi.admin.runReceiptCheck(reportId, again));
      setSt({ state: "ready", view, busyNote: !view.saved && view.result === "unreadable" });
    } catch (err) {
      setSt({ state: "error", message: apiErrorMessage(err, "Chưa đối chiếu được ảnh biên lai. Thử lại sau ít phút."), previous: currentView });
    }
  };

  return (
    <section className="rc" aria-labelledby="rm-title" aria-busy={busy}>
      <div className="rc-head">
        <h3 id="rm-title" className="rc-title">
          Đối chiếu số tài khoản trên biên lai
        </h3>
        {meta && <StatusTag label={meta.label} tone={meta.tone} />}
      </div>

      {st.state === "loading" && <p className="rc-muted">Đang tải kết quả đối chiếu đã lưu…</p>}

      {currentView && <MatchBody view={currentView} evidenceUrl={evidenceUrl} busyNote={st.state === "ready" && st.busyNote === true} />}

      {st.state === "error" && (
        <p className="ad-err" role="alert">
          {st.message}
        </p>
      )}

      {evidenceUrl && st.state !== "loading" && currentView?.result !== "not_applicable" && (
        <div className="rc-actions">
          <button type="button" className="rc-go" disabled={st.state === "busy"} onClick={() => void runCheck(Boolean(currentView?.checked))}>
            {currentView?.checked ? <RefreshCw size={16} aria-hidden="true" /> : <ScanText size={16} aria-hidden="true" />}
            {st.state === "busy" ? "Đang đọc biên lai…" : currentView?.checked ? "Đọc lại biên lai" : "Đọc biên lai"}
          </button>
        </div>
      )}

      <p className="rc-note">{ADVISORY_TEXT}</p>
    </section>
  );
}

function MatchBody({ view, evidenceUrl, busyNote }: { view: ReceiptMatchView; evidenceUrl?: string | null; busyNote: boolean }) {
  if (!view.checked && !view.result) {
    return <p className="rc-muted">{evidenceUrl ? "Chưa đối chiếu ảnh biên lai này. Bấm đọc để so với số tài khoản bị tố cáo." : "Tố cáo này không có ảnh biên lai để đối chiếu."}</p>;
  }

  if (view.result === "not_applicable") {
    return <p className="rc-muted">Tố cáo này không phải số tài khoản ngân hàng nên không cần đối chiếu biên lai.</p>;
  }

  return (
    <div className="rc-body" aria-live="polite">
      {view.result === "mismatch" && <p className="rc-muted">Số trên biên lai khác với số tài khoản bị tố cáo. Hãy xem lại cả hai số bên dưới trước khi quyết định.</p>}
      {view.result === "unreadable" && (
        <p className="rc-muted">
          {busyNote
            ? "Dịch vụ đọc ảnh đang bận nên chưa lưu kết quả. Bạn thử lại sau ít phút."
            : "Chưa đọc rõ số tài khoản trên ảnh biên lai. Đây không phải kết luận hai số khác nhau."}
        </p>
      )}
      {view.partial && <p className="rc-muted">Biên lai che bớt một phần số, đã so đúng phần chữ số nhìn thấy.</p>}

      {(view.reportedAccount || view.receiptAccount || view.checkedAt) && (
        <dl className="ad-dl">
          {view.reportedAccount && (
            <>
              <dt>STK bị tố cáo</dt>
              <dd className="rc-mono">{view.reportedAccount}</dd>
            </>
          )}
          {view.receiptAccount && (
            <>
              <dt>STK trên biên lai</dt>
              <dd className="rc-mono">{view.receiptAccount}</dd>
            </>
          )}
          {view.checkedAt && (
            <>
              <dt>Đọc lúc</dt>
              <dd className="ad-num">{shortTime(view.checkedAt)}</dd>
            </>
          )}
        </dl>
      )}
    </div>
  );
}
