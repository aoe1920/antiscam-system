"use client";

import { useRef, useState } from "react";
import { ScanSearch } from "lucide-react";
import StatusTag from "./StatusTag";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { formatVnd, toReceiptView, type ReceiptView } from "@/lib/receipt";

type State =
  | { state: "idle" }
  | { state: "busy" }
  | { state: "nofetch" }
  | { state: "error"; message: string }
  | { state: "done"; view: ReceiptView };

export const FETCH_FAILED = "Không tải được ảnh chứng từ từ kho lưu trữ. Hãy mở ảnh, lưu về máy rồi chọn ảnh để phân tích.";

/**
 * Phân tích ảnh biên lai cho admin trước khi duyệt tố cáo (FR-5.2): đọc chữ trên ảnh (OCR),
 * soát dấu vết chỉnh sửa, mã QR, trùng ảnh tang vật và tra STK thụ hưởng qua `POST /verify/receipt`.
 */
export default function ReceiptCheck({ evidenceUrl }: { evidenceUrl: string | null | undefined }) {
  const [st, setSt] = useState<State>({ state: "idle" });
  const fileRef = useRef<HTMLInputElement>(null);

  const analyze = async (blob: Blob, name?: string) => {
    setSt({ state: "busy" });
    try {
      setSt({ state: "done", view: toReceiptView(await smartGuardApi.verifyReceipt(blob, name)) });
    } catch (err) {
      setSt({ state: "error", message: apiErrorMessage(err, "Chưa phân tích được biên lai. Thử lại sau ít phút.") });
    }
  };

  const fromUrl = async () => {
    if (!evidenceUrl) return;
    setSt({ state: "busy" });
    let blob: Blob;
    try {
      const res = await fetch(evidenceUrl);
      if (!res.ok) throw new Error(String(res.status));
      blob = await res.blob();
    } catch {
      setSt({ state: "nofetch" });
      return;
    }
    await analyze(blob);
  };

  const picker = (
    <label className="rc-file">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg"
        aria-label="Chọn ảnh biên lai từ máy để phân tích"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void analyze(f, f.name);
        }}
      />
      <span>Chọn ảnh từ máy</span>
    </label>
  );

  return (
    <section className="rc" aria-labelledby="rc-title" aria-busy={st.state === "busy"}>
      <div className="rc-head">
        <h3 id="rc-title" className="rc-title">
          Phân tích biên lai
        </h3>
        {st.state === "done" && <StatusTag label={st.view.label} tone={st.view.tone} />}
      </div>

      {(st.state === "idle" || st.state === "busy") && (
        <>
          <p className="rc-muted">Đọc chữ trên ảnh, soát dấu vết chỉnh sửa, mã QR và tra số tài khoản nhận tiền.</p>
          <div className="rc-actions">
            {evidenceUrl && (
              <button type="button" className="rc-go" onClick={() => void fromUrl()} disabled={st.state === "busy"}>
                <ScanSearch size={16} aria-hidden="true" />
                {st.state === "busy" ? "Đang phân tích…" : "Phân tích ảnh đính kèm"}
              </button>
            )}
            {!evidenceUrl && picker}
          </div>
        </>
      )}

      {st.state === "nofetch" && (
        <>
          <p className="rc-muted" role="status">
            {FETCH_FAILED}
          </p>
          <div className="rc-actions">{picker}</div>
        </>
      )}

      {st.state === "error" && (
        <>
          <p className="ad-err" role="alert">
            {st.message}
          </p>
          <div className="rc-actions">
            {evidenceUrl && (
              <button type="button" className="rc-go" onClick={() => void fromUrl()}>
                Thử lại
              </button>
            )}
            {picker}
          </div>
        </>
      )}

      {st.state === "done" && <ReceiptResult view={st.view} />}
    </section>
  );
}

function ReceiptResult({ view }: { view: ReceiptView }) {
  return (
    <div className="rc-body" aria-live="polite">
      {view.score !== null && (
        <p className="rc-score">
          Điểm bất thường <b>{Math.round(view.score)}</b>/100
        </p>
      )}
      {view.anomalies.length > 0 ? (
        <ul className="rc-list" aria-label="Dấu hiệu bất thường">
          {view.anomalies.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      ) : (
        <p className="rc-muted">Không phát hiện dấu hiệu kỹ thuật bất thường.</p>
      )}
      <dl className="ad-dl">
        {view.account && (
          <>
            <dt>STK nhận tiền</dt>
            <dd>
              <span className="rc-mono">{view.account}</span>
              {view.accountRisk && <span className="rc-risk"> · {view.accountRisk}</span>}
            </dd>
          </>
        )}
        {view.qr && (
          <>
            <dt>Mã QR trên ảnh</dt>
            <dd>
              {view.qr.valid ? "VietQR hợp lệ" : "Sai chuẩn VietQR"}
              {view.qr.bank && ` · ${view.qr.bank}`}
              {view.qr.amount && ` · ${formatVnd(view.qr.amount)}`}
            </dd>
          </>
        )}
        {view.duplicateDistance !== null && (
          <>
            <dt>Trùng ảnh tang vật</dt>
            <dd>Khớp ảnh lừa đảo đã xác nhận (khoảng cách {view.duplicateDistance})</dd>
          </>
        )}
      </dl>
      {view.ocrText && (
        <details className="rc-ocr">
          <summary>Chữ đọc được trên biên lai</summary>
          <p>{view.ocrText}</p>
        </details>
      )}
      {view.warning && <p className="rc-note">{view.warning}</p>}
    </div>
  );
}
