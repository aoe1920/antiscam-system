"use client";

import { useMemo, useState } from "react";
import LocationPicker from "@/components/area/LocationPicker";
import Segmented from "@/components/ui/Segmented";
import DecisionSheet from "./DecisionSheet";
import ReceiptCheck from "./ReceiptCheck";
import ReceiptMatchCard from "./ReceiptMatchCard";
import ReportEntitiesPicker from "./ReportEntitiesPicker";
import StatusTag from "./StatusTag";
import { smartGuardApi } from "@/lib/api";
import type { LatLng } from "@/lib/area";
import { describePlace } from "@/lib/places";
import {
  INCIDENT_LABEL,
  REPORT_STATUS,
  TARGET_LABEL,
  isPendingReport,
  reportPlace,
  shortTime,
  sortReports,
  statusOf,
  type ReportEntity,
  type ReportRow,
} from "@/lib/admin";

function initialConfirmed(report: ReportRow | null): ReportEntity[] {
  if (!report) return [];
  return [{ entity_type: report.entity_type, entity_value: report.entity_value }, ...(report.related_entities ?? [])];
}

function hasExtraEntities(report: ReportRow): boolean {
  return (report.suggested_entities?.length ?? 0) > 0 || (report.related_entities?.length ?? 0) > 0;
}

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
  const [confirmed, setConfirmed] = useState<ReportEntity[]>([]);
  const [moved, setMoved] = useState<LatLng | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const saved = open ? reportPlace(open) : null;
  const place = moved === undefined ? saved : moved;
  const show = (id: string | null) => {
    const next = id ? rows.find((r) => r.report_id === id) ?? null : null;
    setConfirmed(initialConfirmed(next));
    setOpenId(id);
    setMoved(undefined);
    setEditing(false);
  };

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
                      <button type="button" className="ad-rowbtn" onClick={() => show(r.report_id)}>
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
        warning={
          place
            ? "Duyệt sẽ gắn nhãn cảnh báo cho đối tượng và phát cảnh báo tới người dùng trong bán kính 3 km quanh nơi xảy ra."
            : "Duyệt sẽ gắn nhãn cảnh báo cho đối tượng. Báo cáo chưa có nơi xảy ra nên không phát cảnh báo khu vực."
        }
        choices={[
          { decision: "APPROVED", label: "Duyệt, gắn nhãn", tone: "ok" },
          { decision: "REJECTED", label: "Từ chối", tone: "no" },
        ]}
        onClose={() => show(null)}
        onDecide={async (decision, note) => {
          if (!open) return;
          const sendConfirmed = decision === "APPROVED" && hasExtraEntities(open);
          const placeChange = moved === undefined ? undefined : (moved ?? { remove_location: true as const });
          const res = await (sendConfirmed && placeChange
            ? smartGuardApi.admin.moderate(open.report_id, decision, note, confirmed, placeChange)
            : sendConfirmed
              ? smartGuardApi.admin.moderate(open.report_id, decision, note, confirmed)
              : placeChange
                ? smartGuardApi.admin.moderate(open.report_id, decision, note, placeChange)
                : smartGuardApi.admin.moderate(open.report_id, decision, note));
          const failedSync = res.sync_status === "FAILED";
          const extraCount = res.confirmed_entities && res.confirmed_entities.length > 1 ? res.confirmed_entities.length : 0;
          onChanged(
            open.report_id,
            res.status,
            `${open.report_id}: ${statusOf(REPORT_STATUS, res.status).label.toLowerCase()}.${extraCount ? ` Đã xác nhận ${extraCount} đối tượng.` : ""}${failedSync ? " Đồng bộ đồ thị lỗi, bấm Đồng bộ lại." : ""}`,
          );
          show(null);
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
              <dt>Nơi xảy ra</dt>
              <dd>
                {place ? describePlace(place) : "Không có"}
                {isPendingReport(open) && !editing && (
                  <button type="button" className="ad-place" onClick={() => setEditing(true)}>
                    {place ? "Sửa vị trí" : "Thêm vị trí"}
                  </button>
                )}
              </dd>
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
            {editing && <LocationPicker value={place} onChange={setMoved} allowGps={false} compact />}
            <ReportEntitiesPicker
              main={{ entity_type: open.entity_type, entity_value: open.entity_value }}
              suggested={open.suggested_entities}
              related={open.related_entities}
              selected={confirmed}
              readOnly={!isPendingReport(open)}
              onChange={setConfirmed}
            />
            {open.entity_type === "bank_account" && <ReceiptMatchCard key={`rm-${open.report_id}`} reportId={open.report_id} evidenceUrl={open.evidence_url} />}
            <ReceiptCheck key={open.report_id} evidenceUrl={open.evidence_url} />
          </>
        )}
      </DecisionSheet>
    </section>
  );
}
