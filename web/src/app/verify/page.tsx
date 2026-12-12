"use client";

import React, { useEffect, useState } from "react";
import { EntityGraphCanvas } from "@/components/EntityGraphCanvas";
import { TacticWarningBanner } from "@/components/TacticWarningBanner";
import {
  GraphEdgeItem,
  GraphNodeItem,
  RiskLevel,
  smartGuardApi,
  VerificationResponseData,
} from "@/lib/api";

const RISK_STYLES: Record<RiskLevel, { label: string; badge: string }> = {
  SAFE: { label: "AN TOÀN (80–100)", badge: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  CAUTION: { label: "CẦN THẬN TRỌNG (50–79)", badge: "bg-amber-100 text-amber-900 border-amber-300" },
  HIGH_RISK: { label: "NGUY CƠ CAO (25–49)", badge: "bg-orange-100 text-orange-900 border-orange-300" },
  CRITICAL: { label: "NGUY HIỂM NGHIÊM TRỌNG (0–24)", badge: "bg-red-100 text-red-900 border-red-300" },
};

export default function VerificationPortalPage() {
  const [content, setContent] = useState(
    "Cho thuê phòng trọ Q10 giá rẻ bất ngờ 2tr, nhiều người đang hỏi xem, yêu cầu chuyển cọc giữ phòng ngay vào STK 1029384756 hoặc liên hệ 0987654321."
  );
  const [qrPayload, setQrPayload] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerificationResponseData | null>(null);
  const [graph, setGraph] = useState<{ nodes: GraphNodeItem[]; edges: GraphEdgeItem[] }>({
    nodes: [],
    edges: [],
  });
  const [alerts, setAlerts] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    smartGuardApi.fetchNearbyAlerts().then(setAlerts).catch(() => {});
    smartGuardApi.fetchHistory(5).then(setHistory).catch(() => {});
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const imageHashes: string[] = [];
      if (imageFile) {
        const phashRes = await smartGuardApi.verifyImagePhash(imageFile);
        if (phashRes?.calculated_phash) {
          imageHashes.push(phashRes.calculated_phash);
        }
      }
      const res = await smartGuardApi.verifyPost({
        content,
        qr_payloads: qrPayload.trim() ? [qrPayload.trim()] : [],
        image_hashes: imageHashes,
      });
      setResult(res);

      const primaryEntity =
        res.extracted_entities?.bank_accounts?.[0] ||
        res.extracted_entities?.phone_numbers?.[0];
      if (primaryEntity) {
        const g = await smartGuardApi.fetchEntityGraph(primaryEntity, 3);
        setGraph(g);
      } else {
        setGraph({ nodes: [], edges: [] });
      }
      smartGuardApi.fetchHistory(5).then(setHistory).catch(() => {});
    } catch (err: any) {
      setError(err?.response?.data?.detail?.message || "Không thể kết nối máy chủ kiểm chứng.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900">
          Cổng Kiểm Chứng Đa Phương Thức & Đồ Thị Thực Thể
        </h1>
        <p className="text-sm text-slate-600">
          Dán tin nhắn, bài đăng thuê trọ/tuyển dụng, đường dẫn nghi vấn, chuỗi VietQR hoặc ảnh minh họa để phân tích rủi ro.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleAnalyze}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-800">
              Nội dung tin nhắn / Bài đăng / Đường dẫn cần thẩm định
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              placeholder="Dán văn bản từ clipboard, SĐT, STK ngân hàng hoặc URL..."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Chuỗi hoặc URL VietQR Napas (Tùy chọn)
              </label>
              <input
                type="text"
                value={qrPayload}
                onChange={(e) => setQrPayload(e.target.value)}
                placeholder="https://img.vietqr.io/image/970422-..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ảnh bài đăng / Căn hộ kiểm tra trùng lặp pHash
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600"
              />
            </div>
          </div>

          {error && (
            <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? "Đang phân tích sâu..." : "Phân tích & Truy vết Đồ thị"}
          </button>
        </form>

        <aside className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Cảnh báo lừa đảo khu vực (bán kính 3 km)
          </h2>
          {alerts.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa ghi nhận cảnh báo mới quanh khu vực.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {alerts.map((a) => (
                <li key={a.id} className="rounded border border-slate-200 p-2.5">
                  <div className="flex items-center justify-between font-semibold text-red-800">
                    <span>{a.risk_level}</span>
                    <span>{a.distance_meters} m</span>
                  </div>
                  <p className="mt-1 text-slate-800">{a.title}</p>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      {result && (
        <div className="space-y-5">
          <TacticWarningBanner tactics={result.detected_tactics || []} />

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Điểm tín nhiệm</p>
                  <p className="text-3xl font-bold text-slate-900">
                    {result.credit_score} <span className="text-base font-normal text-slate-500">/ 100</span>
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    RISK_STYLES[result.risk_level].badge
                  }`}
                >
                  {RISK_STYLES[result.risk_level].label}
                </span>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
                <p className="font-semibold text-slate-900">Cây phân rã 4 điểm phạt thành phần</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-slate-50 p-2">
                    Đồ thị liên kết (0.40): <strong>{result.penalties.graph_penalty}</strong>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    Thanh toán / Kịch bản (0.25): <strong>{result.penalties.psychology_penalty}</strong>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    Báo cáo cộng đồng (0.20): <strong>{result.penalties.community_penalty}</strong>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    Trùng lặp ảnh pHash (0.15): <strong>{result.penalties.image_penalty}</strong>
                  </div>
                </div>
              </div>

              {result.what_if_scenarios.length > 0 && (
                <div className="space-y-1.5 border-t border-slate-100 pt-3">
                  <p className="text-sm font-semibold text-slate-900">
                    Mô phỏng diễn biến kịch bản giả định (What-If)
                  </p>
                  <ol className="space-y-1 text-xs text-slate-700">
                    {result.what_if_scenarios.map((step, i) => (
                      <li key={i} className="rounded bg-slate-50 px-2.5 py-1.5">
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            <EntityGraphCanvas nodes={graph.nodes} edges={graph.edges} />
          </div>
        </div>
      )}

      {history.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Lịch sử kiểm chứng gần đây</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="pb-2">Loại</th>
                  <th className="pb-2">Nội dung / Định danh</th>
                  <th className="pb-2">Điểm tín nhiệm</th>
                  <th className="pb-2">Mức rủi ro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 font-mono">{item.entity_type}</td>
                    <td className="py-2 max-w-md truncate">{item.entity_value}</td>
                    <td className="py-2 font-semibold">{item.credit_score}</td>
                    <td className="py-2">{item.risk_level}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
