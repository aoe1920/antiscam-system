"use client";

import dynamic from "next/dynamic";
import type { GraphEdgeItem, GraphNodeItem } from "@/lib/api";
import type { ScoringConfig } from "@/lib/scoringConfig";
import type { ResultView } from "@/lib/verifyResult";
import GraphPathView from "./GraphPathView";
import ScoreExplanation from "./ScoreExplanation";
import WhatIfSteps from "./WhatIfSteps";

const EntityGraphCanvas = dynamic(() => import("@/components/EntityGraphCanvas").then((m) => m.EntityGraphCanvas), {
  ssr: false,
  loading: () => <p className="text-sm text-[var(--ink3)]">Đang vẽ đồ thị…</p>,
});

export type GraphState =
  | { state: "none" }
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; nodes: GraphNodeItem[]; edges: GraphEdgeItem[] };

const money = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + " đ";
const percent = (n: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n) + "%";

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h3 className="text-sm font-semibold text-[var(--ink)]">{title}</h3>
      {children}
    </section>
  );
}

export default function ResultDetail({
  view,
  graph,
  scoringConfig,
}: {
  view: ResultView;
  graph: GraphState;
  scoringConfig?: ScoringConfig;
}) {
  const hasBreakdown = (view.scoreExplanation ?? null) !== null || view.penalties !== null;
  const hasGraphSection = (view.graphPath ?? null) !== null || (view.graphNote ?? null) !== null || graph.state !== "none";
  const showWhatIf = view.risk.level !== "SAFE" && view.whatIf.length > 0;

  return (
    <div className="grid gap-6">
      {view.message && <p className="text-[15px] leading-relaxed text-[var(--ink2)]">{view.message}</p>}

      {view.qrWarning && (
        <Block title="Cảnh báo lời mời nhóm">
          <p className="text-sm leading-relaxed text-[var(--ink2)]">{view.qrWarning}</p>
        </Block>
      )}

      {view.qrReason && (
        <Block title="Lưu ý về mã QR">
          <p className="text-sm leading-relaxed text-[var(--ink2)]">{view.qrReason}</p>
        </Block>
      )}

      {view.imageMatch?.isDuplicate && (
        <Block title="Ảnh trùng kho lừa đảo">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-[var(--ink3)]">Độ giống</dt>
            <dd>{percent(view.imageMatch.similarityPercent)}</dd>
            {view.imageMatch.matchedReportId && (
              <>
                <dt className="text-[var(--ink3)]">Mã hồ sơ trùng</dt>
                <dd className="break-all">{view.imageMatch.matchedReportId}</dd>
              </>
            )}
          </dl>
        </Block>
      )}

      {view.ocrText && (
        <Block title="Chữ đọc từ ảnh">
          <p className="rounded-2xl bg-white/10 p-3 text-sm leading-relaxed whitespace-pre-line break-words text-[var(--ink2)]">
            {view.ocrText}
          </p>
        </Block>
      )}

      {view.phoneMeta && (
        <Block title="Nhận diện đầu số & vùng">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-[var(--ink3)]">Định dạng</dt>
            <dd>{view.phoneMeta.formatted}</dd>
            <dt className="text-[var(--ink3)]">Loại thuê bao</dt>
            <dd>{view.phoneMeta.kind}</dd>
            <dt className="text-[var(--ink3)]">Khu vực / Đầu số</dt>
            <dd>{view.phoneMeta.origin}</dd>
          </dl>
          {view.phoneMeta.advisory && <p className="text-xs leading-relaxed text-[var(--ink2)]">{view.phoneMeta.advisory}</p>}
        </Block>
      )}

      {view.qr && (
        <Block title="Thông tin trong mã QR">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-[var(--ink3)]">Ngân hàng</dt>
            <dd>{view.qr.bankName ?? "Không rõ"}</dd>
            <dt className="text-[var(--ink3)]">Số tài khoản</dt>
            <dd>{view.qr.account ?? "Không có"}</dd>
            {view.qr.amount !== null && (
              <>
                <dt className="text-[var(--ink3)]">Số tiền</dt>
                <dd>{money(view.qr.amount)}</dd>
              </>
            )}
            {view.qr.purpose && (
              <>
                <dt className="text-[var(--ink3)]">Nội dung</dt>
                <dd>{view.qr.purpose}</dd>
              </>
            )}
          </dl>
        </Block>
      )}

      {hasBreakdown && (
        <Block title="Cách tính điểm">
          <ScoreExplanation
            explanation={view.scoreExplanation ?? null}
            penalties={view.penalties}
            config={scoringConfig}
            accentColor={view.risk.color}
          />
        </Block>
      )}

      {view.tactics.length > 0 && (
        <Block title="Dấu hiệu thao túng tâm lý">
          <ul className="grid gap-1.5 text-sm">
            {view.tactics.map((t) => (
              <li key={t.code}>{t.label}</li>
            ))}
          </ul>
        </Block>
      )}

      {showWhatIf && (
        <Block title="Nếu bạn làm theo, chuyện có thể diễn ra">
          <WhatIfSteps steps={view.whatIf} riskLevel={view.risk.level} />
        </Block>
      )}

      {view.entities.length > 0 && (
        <Block title="Thông tin tìm thấy trong nội dung">
          <dl className="grid gap-1.5 text-sm">
            {view.entities.map((e) => (
              <div key={e.label} className="flex flex-wrap gap-x-2">
                <dt className="text-[var(--ink3)]">{e.label}:</dt>
                <dd className="break-all">{e.values.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </Block>
      )}

      {hasGraphSection && (
        <Block title="Liên kết với thực thể khác">
          <GraphPathView path={view.graphPath ?? null} note={view.graphNote ?? null} />
          {graph.state === "loading" && <p className="text-sm text-[var(--ink3)]">Đang tải đồ thị…</p>}
          {graph.state === "error" && !view.graphNote && (
            <p className="text-sm text-[var(--ink3)]">Hiện chưa xem được các mối liên kết với tố cáo khác.</p>
          )}
          {graph.state === "ready" &&
            (graph.nodes.length >= 2 || (!view.graphPath && !view.graphNote)) && (
              <EntityGraphCanvas nodes={graph.nodes} edges={graph.edges} />
            )}
        </Block>
      )}
    </div>
  );
}
