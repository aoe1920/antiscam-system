"use client";

import Link from "next/link";
import { OctagonAlert } from "lucide-react";
import { formatScore, rangeText } from "@/lib/risk";
import type { ScoringThresholds } from "@/lib/scoringConfig";
import type { ResultView } from "@/lib/verifyResult";

interface Props {
  view: ResultView;
  onOpenDetail: () => void;
  thresholds?: ScoringThresholds;
}

export default function ResultCapsule({ view, onOpenDetail, thresholds }: Props) {
  const { risk, score, isWhitelisted, phoneMeta } = view;
  const [hi, mid, low] = risk.drop;
  const danger = risk.level === "CRITICAL" || risk.level === "HIGH_RISK" || view.sos;
  const unverified = risk.level === "SAFE" && !isWhitelisted;
  const scoreText = unverified || score === null ? "–" : formatScore(score);

  return (
    <section className="vf-result" aria-labelledby="vf-result-title" aria-live="polite">
      {danger && (
        <p className="vf-alert" role="alert">
          <OctagonAlert size={18} aria-hidden="true" />
          <span>
            <b>Dừng lại.</b> Không chuyển tiền, không gửi mã OTP cho đến khi xác minh được người này.
          </span>
        </p>
      )}
      <div className="ov-capsule">
        <div className="ov-halo">
          <button
            type="button"
            className="ov-dial"
            data-drop
            data-level={risk.level}
            onClick={onOpenDetail}
            style={{ background: `radial-gradient(circle at 68% 72%, ${low} 0%, ${mid} 58%, ${hi} 94%)`, boxShadow: `0 0 34px ${risk.glow}` }}
          >
            <span className="sr-only">Điểm tín nhiệm </span>
            <span className="ov-digits" data-testid="result-score">
              {scoreText}
            </span>{" "}
            <span className="ov-date">{unverified ? "chưa có ghi nhận" : "trên 100 điểm"}</span>
            <span className="sr-only">, mức {risk.label}. Mở chi tiết</span>
          </button>
        </div>
        <div className="ov-panel vf-panel">
          <p className="ov-sub">Kết quả kiểm tra</p>
          <h2 id="vf-result-title" className="ov-title vf-subject" title={view.subject}>
            {view.subject || "Nội dung đã dán"}
          </h2>
          {phoneMeta && (
            <p className="vf-phone-meta">
              {phoneMeta.kind} · {phoneMeta.origin}
            </p>
          )}
          {view.linkNote && <p className="vf-phone-meta">{view.linkNote}</p>}
          <p className="vf-level" data-level={risk.level}>
            <span className="vf-dot" style={{ background: low }} aria-hidden="true" />
            {risk.label} · {rangeText(risk, score, thresholds)}
          </p>
          {view.tactics.length > 0 && (
            <ul className="vf-tactics" aria-label="Dấu hiệu thao túng">
              {view.tactics.map((t) => (
                <li key={t.code}>{t.label}</li>
              ))}
            </ul>
          )}
          <div className="vf-links">
            <button type="button" className="vf-more" onClick={onOpenDetail}>
              Xem chi tiết
            </button>
            {view.reportHref && !(risk.level === "SAFE" && isWhitelisted) && (
              <Link href={view.reportHref} className="vf-more">
                Tố cáo {view.qr || view.reportHref.includes("type=bank_account") ? "tài khoản" : "số"} này
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
