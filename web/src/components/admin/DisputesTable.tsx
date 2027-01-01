"use client";

import { useMemo, useState } from "react";
import Segmented from "@/components/ui/Segmented";
import DecisionSheet from "./DecisionSheet";
import DisputePapers from "./DisputePapers";
import StatusTag from "./StatusTag";
import { smartGuardApi } from "@/lib/api";
import {
  DISPUTE_STATUS,
  INCIDENT_LABEL,
  REPORT_STATUS,
  TARGET_LABEL,
  deadlineText,
  isPendingDispute,
  sortDisputes,
  statusOf,
  type DisputeRow,
  type ReportRow,
} from "@/lib/admin";
import { papersOf, verificationOf } from "@/lib/dispute";

const targetOf = (r: ReportRow) => `${TARGET_LABEL[r.entity_type] ?? r.entity_type} ${r.entity_value}`;

type Filter = "pending" | "all";

interface Props {
  rows: DisputeRow[];
  reports: ReportRow[];
  now: Date;
  onChanged: (id: string, status: string, message: string, note: string) => void;
}

export default function DisputesTable({ rows, reports, now, onChanged }: Props) {
  const [filter, setFilter] = useState<Filter>("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const pending = rows.filter(isPendingDispute).length;
  const shown = useMemo(() => sortDisputes(filter === "pending" ? rows.filter(isPendingDispute) : rows), [rows, filter]);
  const open = rows.find((d) => d.dispute_id === openId) ?? null;
  const reportOf = (id: string) => reports.find((r) => r.report_id === id) ?? null;
  const source = open ? reportOf(open.report_id) : null;
  const papers = open ? papersOf(open.documents).map((p) => p.kind) : [];
  const check = open ? verificationOf(open.auto_verification, papers.includes("front") && papers.includes("back")) : null;
  const late = rows.filter((d) => isPendingDispute(d) && deadlineText(d.deadline_at, now)?.overdue).length;

  return (
    <section className="ad-panel" aria-labelledby="ad-disputes-title">
      <div className="ad-bar">
        <h2 id="ad-disputes-title" className="ad-title">
          Khiếu nại gỡ nhãn
        </h2>
        <Segmented
          options={[
            { id: "pending", label: `Đang xử lý (${pending})` },
            { id: "all", label: `Tất cả (${rows.length})` },
          ]}
          value={filter}
          onChange={setFilter}
          label="Lọc khiếu nại"
        />
      </div>

      {late > 0 && <p className="vf-err">{late} hồ sơ đã quá hạn trả lời, đang xếp ở đầu bảng.</p>}

      {shown.length === 0 ? (
        <p className="ad-empty">{filter === "pending" ? "Không có khiếu nại nào đang chờ." : "Chưa có khiếu nại nào."}</p>
      ) : (
        <div className="ad-scroll" role="region" aria-label="Bảng khiếu nại, cuộn ngang được" tabIndex={0}>
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Mã</th>
                <th scope="col">Người khiếu nại</th>
                <th scope="col">Đối tượng</th>
                <th scope="col">Hạn xử lý</th>
                <th scope="col">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => {
                const dl = isPendingDispute(d) ? deadlineText(d.deadline_at, now) : null;
                const src = reportOf(d.report_id);
                return (
                  <tr key={d.dispute_id}>
                    <th scope="row">
                      <button type="button" className="ad-rowbtn" onClick={() => setOpenId(d.dispute_id)}>
                        {d.dispute_id}
                        <span className="sr-only">, mở chi tiết</span>
                      </button>
                    </th>
                    <td>{d.applicant_name}</td>
                    <td className="ad-num">{src ? targetOf(src) : d.report_id}</td>
                    <td>
                      {dl ? (
                        <span className="ad-due" data-state={dl.overdue ? "over" : dl.urgent ? "soon" : undefined}>
                          {dl.text}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <StatusTag {...statusOf(DISPUTE_STATUS, d.status)} />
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
        title={open?.dispute_id ?? ""}
        subtitle={open ? `Khiếu nại báo cáo ${open.report_id}` : undefined}
        readOnly={!open || !isPendingDispute(open)}
        warning="Chấp nhận sẽ gỡ nhãn cảnh báo khỏi đối tượng trong báo cáo gốc."
        noteLabel="Lý do kết luận, người khiếu nại sẽ đọc được"
        noteMissing="Ghi lý do kết luận để người khiếu nại biết."
        choices={[
          { decision: "ACCEPTED", label: "Chấp nhận, gỡ nhãn", tone: "ok" },
          { decision: "REJECTED", label: "Giữ nguyên nhãn", tone: "no" },
        ]}
        onClose={() => setOpenId(null)}
        onDecide={async (decision, note) => {
          if (!open) return;
          const res = await smartGuardApi.admin.resolve(open.dispute_id, decision, note);
          onChanged(open.dispute_id, res.status, `${open.dispute_id}: ${statusOf(DISPUTE_STATUS, res.status).label.toLowerCase()}.`, note);
          setOpenId(null);
        }}
      >
        {open && (
          <>
            <dl className="ad-dl">
              <dt>Đối tượng</dt>
              <dd>
                {source ? (
                  <>
                    {targetOf(source)} <StatusTag {...statusOf(REPORT_STATUS, source.status)} />
                  </>
                ) : (
                  "Không có trong danh sách báo cáo"
                )}
              </dd>
              {source && (
                <>
                  <dt>Bị tố cáo vì</dt>
                  <dd>
                    {INCIDENT_LABEL[source.incident_type] ?? source.incident_type}
                    {source.description ? <span className="dp-quote">{source.description}</span> : null}
                  </dd>
                </>
              )}
              <dt>Người khiếu nại</dt>
              <dd>{open.applicant_name}</dd>
              <dt>Điện thoại</dt>
              <dd>{open.applicant_phone}</dd>
              <dt>Hạn xử lý</dt>
              <dd>{deadlineText(open.deadline_at, now)?.text ?? "—"}</dd>
              <dt>Lý do</dt>
              <dd className="whitespace-pre-line">{open.reason || "—"}</dd>
              <dt>Giấy tờ</dt>
              <dd>
                <DisputePapers key={open.dispute_id} disputeId={open.dispute_id} documents={open.documents} />
              </dd>
              {!isPendingDispute(open) && (
                <>
                  <dt>Lý do kết luận</dt>
                  <dd className="whitespace-pre-line">{open.resolution_note || "Không ghi"}</dd>
                </>
              )}
            </dl>
            {check && (
              <section className="dp-check" aria-labelledby="dp-check-title">
                <div className="dp-check-head">
                  <h3 id="dp-check-title" className="rc-title">
                    Hệ thống tự xác minh
                  </h3>
                  <span className="dp-muted">
                    Đạt {check.passed.length}/{check.passed.length + check.failed.length} điều kiện
                  </span>
                </div>
                <p className="dp-tier">{check.tier}</p>
                {check.approvedReports !== null && (
                  <p className="dp-muted">
                    {check.approvedReports === 0
                      ? "Chưa có báo cáo nào được duyệt với đối tượng này."
                      : `Có ${check.approvedReports} báo cáo đã duyệt với đối tượng này.`}
                  </p>
                )}
                {check.passed.length > 0 && (
                  <ul className="dp-list" data-tone="ok" aria-label="Điều kiện đạt">
                    {check.passed.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
                {check.failed.length > 0 && (
                  <ul className="dp-list" data-tone="no" aria-label="Điều kiện chưa đạt">
                    {check.failed.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </DecisionSheet>
    </section>
  );
}
