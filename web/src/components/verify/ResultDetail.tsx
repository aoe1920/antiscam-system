"use client";

import dynamic from "next/dynamic";
import type { GraphEdgeItem, GraphNodeItem } from "@/lib/api";
import { PENALTY_ROWS, type ResultView } from "@/lib/verifyResult";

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

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink3)]">{title}</h3>
      {children}
    </section>
  );
}

export default function ResultDetail({ view, graph }: { view: ResultView; graph: GraphState }) {
  return (
    <div className="grid gap-6">
      {view.message && <p className="text-[15px] leading-relaxed text-[var(--ink2)]">{view.message}</p>}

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

      {view.penalties && (
        <Block title="Điểm trừ theo từng nguồn">
          <ul className="grid gap-3">
            {PENALTY_ROWS.map((row) => {
              const v = Number(view.penalties?.[row.key]) || 0;
              const pct = Math.min(100, Math.max(0, v));
              return (
                <li key={row.key} className="grid gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span>
                      {row.label} <span className="text-[var(--ink3)]">· trọng số {row.weight.toLocaleString("vi-VN")}</span>
                    </span>
                    <b>{Math.round(pct)}</b>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: view.risk.color }} />
                  </div>
                </li>
              );
            })}
          </ul>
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

      {view.whatIf.length > 0 && (
        <Block title="Nếu bạn làm theo, chuyện có thể diễn ra">
          <ol className="grid list-decimal gap-1.5 pl-5 text-sm text-[var(--ink2)]">
            {view.whatIf.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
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

      {graph.state !== "none" && (
        <Block title="Liên kết với thực thể khác">
          {graph.state === "loading" && <p className="text-sm text-[var(--ink3)]">Đang tải đồ thị…</p>}
          {graph.state === "error" && <p className="text-sm text-[var(--ink3)]">Chưa tải được đồ thị liên kết.</p>}
          {graph.state === "ready" && <EntityGraphCanvas nodes={graph.nodes} edges={graph.edges} />}
        </Block>
      )}
    </div>
  );
}
