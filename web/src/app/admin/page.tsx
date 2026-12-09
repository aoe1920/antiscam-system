"use client";

import React, { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

export default function AdminDashboardPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [configs, setConfigs] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshAll = async () => {
    try {
      const [r, d, c, l] = await Promise.all([
        apiClient.get("/reports"),
        apiClient.get("/disputes"),
        apiClient.get("/admin/configs"),
        apiClient.get("/admin/audit-logs"),
      ]);
      setReports(r.data.data || []);
      setDisputes(d.data.data || []);
      setConfigs(c.data.data || null);
      setLogs(l.data.data || []);
    } catch {
      setNotice("Chưa kết nối được máy chủ FastAPI tại cổng 8000.");
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const moderate = async (reportId: string, decision: "APPROVED" | "REJECTED") => {
    await apiClient.post(`/admin/reports/${reportId}/moderate`, {
      decision,
      reviewer_note: `Quản trị viên ${decision}`,
    });
    setNotice(`Đã cập nhật báo cáo ${reportId} -> ${decision} & đồng bộ Neo4j Outbox.`);
    refreshAll();
  };

  const resolveDispute = async (disputeId: string, decision: "ACCEPTED" | "REJECTED") => {
    await apiClient.post(`/admin/disputes/${disputeId}/resolve`, {
      decision,
      resolution_note: `Xử lý khiếu nại: ${decision}`,
    });
    setNotice(`Đã xử lý khiếu nại ${disputeId} -> ${decision}.`);
    refreshAll();
  };

  const saveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.put("/admin/configs", {
        w_graph: Number(configs.w_graph),
        w_payment: Number(configs.w_payment),
        w_script: Number(configs.w_script),
        w_image: Number(configs.w_image),
      });
      setNotice("Đã lưu bộ trọng số (tổng = 1.00) và ghi nhật ký kiểm toán.");
      refreshAll();
    } catch (err: any) {
      setNotice(err?.response?.data?.detail?.message || "Lỗi cập nhật trọng số.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Bảng Điều Khiển Quản Trị Hệ Thống</h1>
        <button
          onClick={() => apiClient.post("/admin/outbox/retry").then(refreshAll)}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
        >
          Đồng bộ lại Outbox Neo4j
        </button>
      </div>

      {notice && (
        <p className="rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800">
          {notice}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Hàng đợi kiểm duyệt báo cáo (FR-5.2)</h2>
          <ul className="space-y-2.5 text-xs">
            {reports.map((r) => (
              <li key={r.report_id} className="flex items-center justify-between rounded border border-slate-100 p-2.5">
                <div>
                  <p className="font-semibold text-slate-900">
                    {r.report_id} — {r.entity_value} ({r.status})
                  </p>
                  <p className="text-slate-600">{r.description}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => moderate(r.report_id, "APPROVED")}
                    className="rounded bg-emerald-700 px-2.5 py-1 text-white"
                  >
                    Duyệt
                  </button>
                  <button
                    onClick={() => moderate(r.report_id, "REJECTED")}
                    className="rounded bg-slate-200 px-2.5 py-1 text-slate-800"
                  >
                    Từ chối
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Hồ sơ khiếu nại chính chủ 48h (FR-5.3)</h2>
          {disputes.length === 0 ? (
            <p className="text-xs text-slate-500">Không có khiếu nại chờ xử lý.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {disputes.map((d) => (
                <li key={d.dispute_id} className="flex items-center justify-between rounded border border-slate-100 p-2.5">
                  <div>
                    <p className="font-semibold">
                      {d.dispute_id} ({d.applicant_name}) — {d.status}
                    </p>
                    <p className="text-slate-600">{d.reason}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => resolveDispute(d.dispute_id, "ACCEPTED")}
                      className="rounded bg-slate-900 px-2.5 py-1 text-white"
                    >
                      Gỡ nhãn
                    </button>
                    <button
                      onClick={() => resolveDispute(d.dispute_id, "REJECTED")}
                      className="rounded bg-slate-200 px-2.5 py-1 text-slate-800"
                    >
                      Bác bỏ
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {configs && (
        <form onSubmit={saveWeights} className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Cấu hình trọng số chấm điểm tín nhiệm (Tổng bắt buộc = 1.00 — FR-5.5)
          </h2>
          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            {(["w_graph", "w_payment", "w_script", "w_image"] as const).map((key) => (
              <label key={key} className="space-y-1">
                <span className="font-mono text-slate-600">{key}</span>
                <input
                  type="number"
                  step="0.05"
                  value={configs[key]}
                  onChange={(e) => setConfigs({ ...configs, [key]: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            ))}
          </div>
          <button type="submit" className="mt-3 rounded bg-slate-900 px-4 py-1.5 text-xs font-medium text-white">
            Lưu tham số
          </button>
        </form>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Nhật ký kiểm toán quản trị (Audit Logs)</h2>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">Chưa phát sinh thao tác quản trị.</p>
        ) : (
          <ul className="space-y-1.5 text-xs font-mono text-slate-700">
            {logs.slice(0, 8).map((log) => (
              <li key={log.id}>
                [{log.created_at}] {log.action} on {log.target_table} ({log.target_id})
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
