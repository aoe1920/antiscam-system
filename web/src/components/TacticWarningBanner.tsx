"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";

const TACTIC_DESCRIPTIONS: Record<string, string> = {
  URGENCY: "Thúc ép thời gian / Tạo áp lực khan hiếm giả tạo",
  DEPOSIT: "Yêu cầu chuyển khoản đặt cọc hoặc nộp phí trước",
  COMMISSION: "Mồi nhử việc nhẹ lương cao / Hoàn tiền hoa hồng nhiệm vụ",
  AUTHORITY: "Mạo danh cơ quan công an, viện kiểm sát, tòa án đe dọa",
};

interface Props {
  tactics: string[];
}

/**
 * Dải cảnh báo đòn tâm lý hiển thị độc lập với nhãn màu rủi ro (PA03 mục 3.4.2, TC-34).
 */
export function TacticWarningBanner({ tactics }: Props) {
  if (!tactics || tactics.length === 0) return null;

  return (
    <section
      aria-label="Cảnh báo đòn thao túng tâm lý"
      className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">
            Phát hiện {tactics.length} đòn thao túng tâm lý trong nội dung
          </p>
          <ul className="list-inside list-disc space-y-1 text-sm text-amber-900">
            {tactics.map((code) => (
              <li key={code}>
                <span className="font-mono font-semibold">{code}</span>:{" "}
                {TACTIC_DESCRIPTIONS[code] || code}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
