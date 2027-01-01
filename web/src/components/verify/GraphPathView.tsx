"use client";

import { ArrowDown, AlertCircle } from "lucide-react";
import { formatPhone } from "@/lib/phone";
import type { GraphPathData, GraphPathNode } from "@/lib/verifyResult";

interface Props {
  path: GraphPathData | null;
  note: string | null;
}

const NODE_TYPE_LABEL: Record<string, string> = {
  phone_number: "Số điện thoại",
  bank_account: "Số tài khoản",
  domain: "Tên miền",
  social_profile: "Mạng xã hội",
  image: "Ảnh bằng chứng",
  report: "Tố cáo đã duyệt",
};

function nodeDisplayLabel(node: GraphPathNode): string {
  if (node.type === "phone_number" && /^\+?[\d\s.\-()]{8,14}$/.test(node.label)) {
    return formatPhone(node.label);
  }
  return node.label;
}

export default function GraphPathView({ path, note }: Props) {
  if (!path && !note) return null;

  return (
    <div className="grid gap-3">
      {note && (
        <p className="flex items-start gap-2 rounded-2xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-sm leading-relaxed text-[var(--ink)]" role="status">
          <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{note}</span>
        </p>
      )}

      {path && path.nodes.length > 0 && (
        <div className="grid gap-2" aria-label={`Đường liên kết gồm ${path.steps} bước`}>
          <p className="text-xs text-[var(--ink2)]">
            Cách tố cáo đã duyệt <b className="tabular-nums text-[var(--ink)]">{path.steps} bước</b> (đường ngắn nhất)
          </p>
          <ol className="grid gap-0">
            {path.nodes.map((node, index) => {
              const isReport = node.type === "report";
              const isFirst = index === 0;
              const edge = index < path.edges.length ? path.edges[index] : null;
              const typeText = NODE_TYPE_LABEL[node.type] ?? "Đối tượng";
              return (
                <li key={node.id || index} className="grid gap-0">
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 ${
                      isReport
                        ? "border-[#ff7b7b]/60 bg-[#ff7b7b]/15"
                        : isFirst
                          ? "border-white/35 bg-white/15"
                          : "border-white/20 bg-white/10"
                    }`}
                  >
                    <p className="text-xs text-[var(--ink3)]">{isReport ? typeText : `${typeText}${isFirst ? " (đang kiểm tra)" : ""}`}</p>
                    <p className="mt-0.5 break-all text-sm font-semibold text-[var(--ink)]">
                      {nodeDisplayLabel(node)}
                      {isReport && node.incident_label ? ` (${node.incident_label})` : ""}
                    </p>
                  </div>
                  {edge && (
                    <div className="flex items-center gap-2 py-1.5 pl-4 text-xs text-[var(--ink2)]">
                      <ArrowDown size={14} className="shrink-0 text-[var(--ink3)]" aria-hidden="true" />
                      <span>{edge.label}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
