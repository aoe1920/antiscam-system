"use client";

import { useMemo, useState } from "react";
import Segmented from "@/components/ui/Segmented";
import DecisionSheet from "./DecisionSheet";
import StatusTag from "./StatusTag";
import { smartGuardApi } from "@/lib/api";
import { DISPUTE_STATUS, deadlineText, isPendingDispute, sortDisputes, statusOf, type DisputeRow } from "@/lib/admin";

type Filter = "pending" | "all";

interface Props {
  rows: DisputeRow[];
  now: Date;
  onChanged: (id: string, status: string, message: string) => void;
}

export default function DisputesTable({ rows, now, onChanged }: Props) {
  const [filter, setFilter] = useState<Filter>("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const pending = rows.filter(isPendingDispute).length;
  const shown = useMemo(() => sortDisputes(filter === "pending" ? rows.filter(isPendingDispute) : rows), [rows, filter]);
  const open = rows.find((d) => d.dispute_id === openId) ?? null;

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

      {shown.length === 0 ? (
        <p className="ad-empty">{filter === "pending" ? "Không có khiếu nại nào đang chờ." : "Chưa có khiếu nại nào."}</p>
      ) : (
        <div className="ad-scroll" role="region" aria-label="Bảng khiếu nại, cuộn ngang được" tabIndex={0}>
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Mã</th>
                <th scope="col">Người khiếu nại</th>
                <th scope="col">Báo cáo</th>
                <th scope="col">Hạn xử lý</th>
                <th scope="col">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => {
                const dl = isPendingDispute(d) ? deadlineText(d.deadline_at, now) : null;
                return (
                  <tr key={d.dispute_id}>
                    <th scope="row">
                      <button type="button" className="ad-rowbtn" onClick={() => setOpenId(d.dispute_id)}>
                        {d.dispute_id}
                        <span className="sr-only">, mở chi tiết</span>
                      </button>
                    </th>
                    <td>{d.applicant_name}</td>
                    <td className="ad-num">{d.report_id}</td>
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
        choices={[
          { decision: "ACCEPTED", label: "Chấp nhận, gỡ nhãn", tone: "ok" },
          { decision: "REJECTED", label: "Bác bỏ", tone: "no" },
        ]}
        onClose={() => setOpenId(null)}
        onDecide={async (decision, note) => {
          if (!open) return;
          const res = await smartGuardApi.admin.resolve(open.dispute_id, decision, note);
          onChanged(open.dispute_id, res.status, `${open.dispute_id}: ${statusOf(DISPUTE_STATUS, res.status).label.toLowerCase()}.`);
          setOpenId(null);
        }}
      >
        {open && (
          <dl className="ad-dl">
            <dt>Người khiếu nại</dt>
            <dd>{open.applicant_name}</dd>
            <dt>Điện thoại</dt>
            <dd>{open.applicant_phone}</dd>
            <dt>Hạn xử lý</dt>
            <dd>{deadlineText(open.deadline_at, now)?.text ?? "—"}</dd>
            <dt>Lý do</dt>
            <dd className="whitespace-pre-line">{open.reason || "—"}</dd>
          </dl>
        )}
      </DecisionSheet>
    </section>
  );
}
