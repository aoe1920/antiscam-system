"use client";

import type { RiskLevel } from "@/lib/risk";

interface Props {
  steps: string[];
  riskLevel: RiskLevel;
}

const STEP_PREFIX = /^Bước\s*(\d+)\s*:\s*/i;

export default function WhatIfSteps({ steps, riskLevel }: Props) {
  if (riskLevel === "SAFE" || steps.length === 0) return null;

  return (
    <ol className="grid gap-3" aria-label="Kịch bản nếu bạn làm theo">
      {steps.map((raw, idx) => {
        const match = raw.match(STEP_PREFIX);
        const stepNum = match ? match[1] : String(idx + 1);
        const text = match ? raw.slice(match[0].length).trim() : raw;
        return (
          <li key={idx} className="grid grid-cols-[28px_1fr] items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 grid h-7 w-7 place-items-center rounded-full border border-white/30 bg-white/10 text-xs font-semibold tabular-nums text-[var(--ink)]"
            >
              {stepNum}
            </span>
            <p className="text-sm leading-relaxed text-[var(--ink2)]">
              <span className="sr-only">Bước {stepNum}: </span>
              {text}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
