"use client";

import type { PenaltyBreakdown } from "@/lib/api";
import { formatScore } from "@/lib/risk";
import { DEFAULT_SCORING_CONFIG, type ScoringConfig } from "@/lib/scoringConfig";
import type { ScoreExplanationData } from "@/lib/verifyResult";
import { penaltyRowsFor } from "@/lib/verifyResult";

interface Props {
  explanation: ScoreExplanationData | null;
  penalties: PenaltyBreakdown | null;
  config?: ScoringConfig;
  accentColor: string;
}

const fmtNum = (n: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n);
const fmtWeight = (w: number) => `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(w * 100)}%`;

export default function ScoreExplanation({ explanation, penalties, config, accentColor }: Props) {
  if (explanation) {
    return (
      <div className="grid gap-3">
        <div className="flex items-center justify-between text-sm text-[var(--ink2)]">
          <span>Điểm ban đầu</span>
          <b className="tabular-nums text-[var(--ink)]">{formatScore(explanation.base_score)}</b>
        </div>

        <ul className="grid gap-3.5" aria-label="Các phần trừ điểm">
          {explanation.components.map((comp) => {
            const pct = Math.min(100, Math.max(0, comp.penalty));
            const hasDeduction = comp.deduction > 0;
            return (
              <li key={comp.key} className="grid gap-1.5 border-t border-white/15 pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--ink)]">{comp.label}</span>
                    <span className="mt-0.5 block text-xs text-[var(--ink3)] tabular-nums">
                      Điểm phạt {fmtNum(comp.penalty)} · trọng số {fmtWeight(comp.weight)}
                    </span>
                  </div>
                  <b className="shrink-0 tabular-nums text-[var(--ink)]">
                    {hasDeduction ? `−${fmtNum(comp.deduction)}` : "0"}
                  </b>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: hasDeduction ? accentColor : "rgba(255,255,255,0.2)" }}
                  />
                </div>
                {comp.evidence.length > 0 && (
                  <ul className="mt-0.5 grid gap-1 pl-4 text-xs leading-relaxed text-[var(--ink2)] list-disc">
                    {comp.evidence.map((line, i) => (
                      <li key={i} className="break-words">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        {explanation.adjustments.length > 0 && (
          <ul className="grid gap-2 border-t border-white/20 pt-3" aria-label="Điều chỉnh thêm">
            {explanation.adjustments.map((adj, i) => (
              <li key={`${adj.code}-${i}`} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-[var(--ink2)]">{adj.label}</span>
                <b className="shrink-0 tabular-nums text-[var(--ink)]">
                  {adj.deduction > 0 ? `−${fmtNum(adj.deduction)}` : "Nâng mức"}
                </b>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between border-t border-white/25 pt-3 text-sm">
          <span className="font-semibold text-[var(--ink)]">Điểm cuối</span>
          <b className="text-base tabular-nums" style={{ color: accentColor }}>
            {formatScore(explanation.final_score)}
          </b>
        </div>
      </div>
    );
  }

  if (!penalties) return null;

  const weights = config?.weights ?? DEFAULT_SCORING_CONFIG.weights;
  const rows = penaltyRowsFor(weights);

  return (
    <ul className="grid gap-3">
      {rows.map((row) => {
        const v = Number(penalties[row.key]) || 0;
        const pct = Math.min(100, Math.max(0, v));
        return (
          <li key={row.key} className="grid gap-1.5">
            <div className="flex justify-between gap-2 text-sm">
              <span>
                {row.label} <span className="text-[var(--ink3)] tabular-nums">· trọng số {fmtWeight(row.weight)}</span>
              </span>
              <b className="tabular-nums">{Math.round(pct)}</b>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: accentColor }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
