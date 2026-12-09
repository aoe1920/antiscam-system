"use client";

import React, { useState } from "react";
import { apiClient } from "@/lib/api";

export default function ReportAndDisputePage() {
  const [entityType, setEntityType] = useState("bank_account");
  const [entityValue, setEntityValue] = useState("");
  const [incidentType, setIncidentType] = useState("DEPOSIT_SCAM");
  const [description, setDescription] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  const [reportId, setReportId] = useState("rep_demo_001");
  const [applicantName, setApplicantName] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [citizenId, setCitizenId] = useState("");
  const [reason, setReason] = useState("");
  const [disputeStatus, setDisputeStatus] = useState<string | null>(null);

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receipt) {
      setReportStatus("Bắt buộc đính kèm tối thiểu 1 ảnh biên lai ủy nhiệm chi ngân hàng (FR-5.1).");
      return;
    }
    const form = new FormData();
    form.append("entity_type", entityType);
    form.append("entity_value", entityValue);
    form.append("incident_type", incidentType);
    form.append("description", description);
    form.append("evidence_image", receipt);
    try {
      const res = await apiClient.post("/reports/submit", form);
      setReportStatus(`Đã tiếp nhận báo cáo mã ${res.data.data.report_id} (${res.data.data.status}).`);
    } catch (err: any) {
      setReportStatus(err?.response?.data?.detail?.message || "Gửi báo cáo thất bại.");
    }
  };

  const submitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiClient.post("/disputes/submit", {
        report_id: reportId,
        applicant_name: applicantName,
        applicant_phone: applicantPhone,
        citizen_id: citizenId,
        reason,
      });
      setDisputeStatus(
        `Đã ghi nhận khiếu nại ${res.data.data.dispute_id}. Hạn xử lý 48 giờ làm việc: ${res.data.data.deadline_at}`
      );
    } catch (err: any) {
      setDisputeStatus(err?.response?.data?.detail?.message || "Gửi khiếu nại thất bại.");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={submitReport} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
        <h1 className="text-lg font-bold text-slate-900">Gửi Báo Cáo Tố Cáo Lừa Đảo (FR-5.1)</h1>
        <p className="text-xs text-slate-600">
          Bắt buộc kèm ảnh biên lai chuyển khoản / ủy nhiệm chi để chống tố cáo nặc danh sai sự thật.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="bank_account">Số tài khoản ngân hàng</option>
            <option value="phone_number">Số điện thoại</option>
            <option value="domain">Tên miền / Website</option>
            <option value="social_profile">Tài khoản mạng xã hội</option>
          </select>
          <input
            value={entityValue}
            onChange={(e) => setEntityValue(e.target.value)}
            required
            placeholder="Nhập STK, SĐT hoặc URL..."
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <select
          value={incidentType}
          onChange={(e) => setIncidentType(e.target.value)}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="DEPOSIT_SCAM">Lừa đặt cọc phòng trọ / nhà ở</option>
          <option value="TASK_SCAM">Tuyển CTV nạp tiền làm nhiệm vụ</option>
          <option value="AUTHORITY_IMPERSONATION">Mạo danh cơ quan công quyền</option>
          <option value="PHISHING">Giả mạo đường dẫn ngân hàng / dịch vụ công</option>
        </select>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          placeholder="Mô tả chi tiết diễn biến vụ việc..."
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Ảnh biên lai ủy nhiệm chi ngân hàng (Bắt buộc)
          </label>
          <input
            type="file"
            accept="image/png,image/jpeg"
            required
            onChange={(e) => setReceipt(e.target.files?.[0] || null)}
            className="w-full text-xs"
          />
        </div>
        {reportStatus && <p className="rounded bg-slate-100 p-2.5 text-xs text-slate-800">{reportStatus}</p>}
        <button type="submit" className="rounded bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800">
          Gửi hồ sơ tố cáo
        </button>
      </form>

      <form onSubmit={submitDispute} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">Khiếu Nại Chính Chủ Gỡ Nhãn Cảnh Báo (FR-5.3)</h2>
        <p className="text-xs text-slate-600">
          Số CCCD chỉ được băm một chiều SHA-256 để bảo vệ dữ liệu cá nhân; cam kết xử lý trong 48 giờ làm việc.
        </p>
        <input
          value={reportId}
          onChange={(e) => setReportId(e.target.value)}
          required
          placeholder="Mã báo cáo cần khiếu nại (VD: rep_demo_001)"
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            value={applicantName}
            onChange={(e) => setApplicantName(e.target.value)}
            required
            placeholder="Họ và tên chủ tài khoản"
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={applicantPhone}
            onChange={(e) => setApplicantPhone(e.target.value)}
            required
            placeholder="Số điện thoại liên hệ"
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <input
          value={citizenId}
          onChange={(e) => setCitizenId(e.target.value)}
          required
          placeholder="Số CCCD 12 chữ số (hệ thống chỉ lưu mã băm SHA-256)"
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          placeholder="Giải trình lý do khiếu nại và đối chiếu giao dịch hợp pháp..."
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        {disputeStatus && <p className="rounded bg-slate-100 p-2.5 text-xs text-slate-800">{disputeStatus}</p>}
        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
          Gửi yêu cầu khiếu nại (48h SLA)
        </button>
      </form>
    </div>
  );
}
