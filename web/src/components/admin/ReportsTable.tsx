"use client";

import { useMemo, useState } from "react";
import Segmented from "@/components/ui/Segmented";
import DecisionSheet from "./DecisionSheet";
import ReceiptCheck from "./ReceiptCheck";
import StatusTag from "./StatusTag";
import { smartGuardApi } from "@/lib/api";
import { INCIDENT_LABEL, REPORT_STATUS, TARGET_LABEL, isPendingReport, shortTime, sortReports, statusOf, type ReportRow } from "@/lib/admin";

type Filter = "pending" | "all";

interface Props {
  rows: ReportRow[];
  onChanged: (id: string, status: string, message: string) => void;
}

export default function ReportsTable({ rows, onChanged }: Props) {
  const [filter, setFilter] = useState<Filter>("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const pending = rows.filter(isPendingReport).length;
  const shown = useMemo(() => sortReports(filter === "pending" ? rows.filter(isPendingReport) : rows), [rows, filter]);
  const open = rows.find((r) => r.report_id === openId) ?? null;

  return (
    <section className="ad-panel" aria-labelledby="ad-reports-title">
      <div className="ad-bar">
        <h2 id="ad-reports-title" className="ad-title">
          Báo cáo tố cáo
        </h2>
        <Segmented
          options={[
            { id: "pending", label: `Chờ duyệt (${pending})` },
            { id: "all", label: `Tất cả (${rows.length})` },
          ]}
          value={filter}
          onChange={setFilter}
          label="Lọc báo cáo"
        />
      </div>

      {shown.length === 0 ? (
        <p className="ad-empty">{filter === "pending" ? "Không còn báo cáo nào chờ duyệt." : "Chưa có báo cáo nào."}</p>
      ) : (
        <div className="ad-scroll" role="region" aria-label="Bảng báo cáo, cuộn ngang được" tabIndex={0}>
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Mã</th>
                <th scope="col">Đối tượng</th>
                <th scope="col">Loại</th>
                <th scope="col">Gửi lúc</th>
                <th scope="col">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const st = statusOf(REPORT_STATUS, r.status);
                return (
                  <tr key={r.report_id}>
                    <th scope="row">
                      <button type="button" className="ad-rowbtn" onClick={() => setOpenId(r.report_id)}>
                        {r.report_id}
                        <span className="sr-only">, mở chi tiết</span>
                      </button>
                    </th>
                    <td>
                      <span className="ad-kind">{TARGET_LABEL[r.entity_type] ?? r.entity_type}</span> {r.entity_value}
                    </td>
                    <td>{INCIDENT_LABEL[r.incident_type] ?? r.incident_type}</td>
                    <td className="ad-num">{shortTime(r.created_at)}</td>
                    <td>
                      <StatusTag {...st} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <DecisionSheet
        open={open !== null}
        title={open?.report_id ?? ""}
        subtitle={open ? `${TARGET_LABEL[open.entity_type] ?? open.entity_type} ${open.entity_value}` : undefined}
        readOnly={!open || !isPendingReport(open)}
        warning="Duyệt sẽ gắn nhãn cảnh báo cho đối tượng và phát cảnh báo tới người dùng trong bán kính 3 km."
        choices={[
          { decision: "APPROVED", label: "Duyệt, gắn nhãn", tone: "ok" },
          { decision: "REJECTED", label: "Từ chối", tone: "no" },
        ]}
        onClose={() => setOpenId(null)}
        onDecide={async (decision, note) => {
          if (!open) return;
          const res = await smartGuardApi.admin.moderate(open.report_id, decision, note);
          const failedSync = res.sync_status === "FAILED";
          onChanged(
            open.report_id,
            res.status,
            `${open.report_id}: ${statusOf(REPORT_STATUS, res.status).label.toLowerCase()}.${failedSync ? " Đồng bộ đồ thị lỗi, bấm Đồng bộ lại." : ""}`,
          );
          setOpenId(null);
        }}
      >
        {open && (
          <>
            <dl className="ad-dl">
              <dt>Loại lừa đảo</dt>
              <dd>{INCIDENT_LABEL[open.incident_type] ?? open.incident_type}</dd>
              <dt>Trạng thái</dt>
              <dd>
                <StatusTag {...statusOf(REPORT_STATUS, open.status)} />
              </dd>
              <dt>Mô tả</dt>
              <dd className="whitespace-pre-line">{open.description || "—"}</dd>
              <dt>Biên lai</dt>
              <dd>
                {open.evidence_url ? (
                  <a href={open.evidence_url} target="_blank" rel="noopener noreferrer" className="underline">
                    Mở ảnh biên lai
                  </a>
                ) : (
                  "Không có ảnh"
                )}
              </dd>
            </dl>
            <ReceiptCheck key={open.report_id} evidenceUrl={open.evidence_url} />
          </>
        )}
      </DecisionSheet>
    </section>
  );
}
