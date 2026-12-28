"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Search, X } from "lucide-react";
import { formatPhone } from "@/lib/phone";
import { formatScore, verifiedRiskOf } from "@/lib/risk";
import { matchesQuery } from "@/lib/historySearch";

export const HISTORY_SHOWN = 10;

export type HistoryState = { state: "loading" } | { state: "error" } | { state: "ready"; items: unknown[]; local?: boolean };

const TYPE_LABEL: Record<string, string> = {
  phone_number: "SĐT",
  bank_account: "STK",
  qr_code: "QR",
  vietqr: "QR",
  content_text: "Nội dung",
  post_content: "Nội dung",
  text: "Nội dung",
  url: "Link",
  domain: "Link",
};

interface Row {
  id: string;
  type: string;
  value: string;
  score: number | null;
  level: string | null;
  whitelisted: boolean;
  at: Date | null;
}

function toRows(items: unknown[]): Row[] {
  const out: Row[] = [];
  items.forEach((raw, i) => {
    if (!raw || typeof raw !== "object") return;
    const r = raw as Record<string, unknown>;
    const at = typeof r.created_at === "string" ? new Date(r.created_at) : null;
    out.push({
      id: typeof r.id === "string" ? r.id : `row-${i}`,
      type: typeof r.entity_type === "string" ? r.entity_type : "",
      value: typeof r.entity_value === "string" ? r.entity_value : "",
      score: typeof r.credit_score === "number" && Number.isFinite(r.credit_score) ? r.credit_score : null,
      level: typeof r.risk_level === "string" ? r.risk_level : null,
      whitelisted: r.is_whitelisted === true,
      at: at && !Number.isNaN(at.getTime()) ? at : null,
    });
  });
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");
const when = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;

export default function HistoryList({ history, onRetry }: { history: HistoryState; onRetry: () => void }) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const rows = history.state === "ready" ? toRows(history.items) : [];
  const q = query.trim();
  const view = rows.map((r) => {
    const risk = verifiedRiskOf(r.level, r.score ?? undefined, r.whitelisted);
    const displayVal = r.type === "phone_number" ? formatPhone(r.value) : r.value;
    const typeLabel = TYPE_LABEL[r.type] ?? (r.type || "Khác");
    const unverified = risk.level === "SAFE" && !r.whitelisted;
    const scoreText = unverified || r.score === null ? "Chưa rõ" : `${formatScore(r.score)}/100`;
    return { r, risk, displayVal, typeLabel, scoreText, label: unverified ? "Chưa rõ" : risk.label };
  });
  const shown = q ? view.filter((v) => matchesQuery([v.r.value, v.displayVal, v.typeLabel, v.label], q)) : view.slice(0, HISTORY_SHOWN);

  return (
    <section id="history" className="vf-hist frost" aria-labelledby="vf-hist-title">
      <div className="vf-hist-head">
        <h2 id="vf-hist-title" className="vf-hist-title">
          Lịch sử kiểm tra
        </h2>
        {rows.length > 0 && (
          <div className="vf-search">
            <Search size={15} aria-hidden="true" />
            <label htmlFor={searchId} className="sr-only">
              Tìm trong lịch sử kiểm tra
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              placeholder="Tìm số, nội dung, mức rủi ro…"
              autoComplete="off"
              enterKeyHint="search"
            />
            {query && (
              <button type="button" className="vf-search-clear" onClick={() => setQuery("")} aria-label="Xoá từ khóa tìm kiếm">
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
      {history.state === "loading" && <p className="vf-muted">Đang tải…</p>}
      {history.state === "ready" && history.local && (
        <p className="vf-muted vf-hist-local">
          Lịch sử này chỉ lưu trên trình duyệt này.{" "}
          <Link href="/login?next=/verify%23history" className="vf-link">
            Đăng nhập
          </Link>{" "}
          để xem chung trên web và app điện thoại.
        </p>
      )}
      {history.state === "error" && (
        <p className="vf-muted">
          Chưa tải được lịch sử.{" "}
          <button type="button" className="vf-link" onClick={onRetry}>
            Thử lại
          </button>
        </p>
      )}
      {history.state === "ready" && rows.length === 0 && <p className="vf-muted">Chưa có lượt kiểm tra nào.</p>}
      {q && (
        <p className="vf-hist-count" role="status">
          {shown.length > 0 ? `Tìm thấy ${shown.length} lượt khớp “${q}”` : `Không có lượt nào khớp “${q}”.`}
        </p>
      )}
      {shown.length > 0 && (
        <ul className={q ? "vf-rows vf-rows-found" : "vf-rows"}>
          {shown.map(({ r, risk, displayVal, typeLabel, scoreText }) => (
            <li key={r.id} className="vf-row">
              <span className="vf-dot" style={{ background: risk.drop[2] }} aria-hidden="true" />
              <span className="vf-type">{typeLabel}</span>
              <span className="vf-val" title={displayVal}>
                {displayVal || "—"}
              </span>
              <span className="vf-score">
                {scoreText}
                <span className="sr-only">
                  {" "}
                  điểm, {risk.label}
                </span>
              </span>
              {r.at && <time dateTime={r.at.toISOString()}>{when(r.at)}</time>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
