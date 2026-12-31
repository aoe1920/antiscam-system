"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import DetailSheet from "@/components/overview/DetailSheet";
import Field from "@/components/ui/Field";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import {
  BANK_FIELDS,
  draftOf,
  filterBanks,
  safeLogoUrl,
  testAccount,
  toBankPayload,
  toBanks,
  validateBank,
  type BankDraft,
  type BankField,
  type BankRow,
} from "@/lib/banks";
import type { Errors } from "@/lib/reportForm";

interface Props {
  rows: BankRow[];
  onSaved: (bank: BankRow, message: string) => void;
}

type Editing = { mode: "new" } | { mode: "edit"; bin: string } | null;

const savedRow = (data: unknown, sent: BankRow): BankRow => toBanks([data])[0] ?? { ...sent, logo_url: safeLogoUrl(sent.logo_url) };

function BankMark({ url, className = "bk-logo", alt = "" }: { url: string | null; className?: string; alt?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safe = safeLogoUrl(url);
  if (!safe || failedUrl === safe) return null;
  return <img src={safe} alt={alt} width={28} height={28} className={className} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedUrl(safe)} />;
}

export default function BanksPanel({ rows, onSaved }: Props) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const shown = useMemo(() => filterBanks(rows, query), [rows, query]);
  const current = editing?.mode === "edit" ? rows.find((b) => b.bin === editing.bin) : undefined;

  const toggle = async (b: BankRow) => {
    if (toggling) return;
    setToggling(b.bin);
    setRowError(null);
    const sent = { ...b, is_active: !b.is_active };
    try {
      const saved = savedRow(await smartGuardApi.admin.saveBank(sent, b.bin), sent);
      onSaved(saved, `${saved.short_name}: ${saved.is_active ? "đã bật" : "đã ngừng"} nhận diện.`);
    } catch (err) {
      setRowError(apiErrorMessage(err, `Chưa đổi được trạng thái ${b.short_name}.`));
    } finally {
      setToggling(null);
    }
  };

  return (
    <section className="ad-panel" aria-labelledby="ad-banks-title">
      <div className="ad-bar">
        <h2 id="ad-banks-title" className="ad-title">
          Danh mục ngân hàng Napas
        </h2>
        <button type="button" className="ad-sync" onClick={() => setEditing({ mode: "new" })} data-drop>
          <Plus size={16} aria-hidden="true" />
          Thêm ngân hàng
        </button>
      </div>
      <Field id="ad-bank-q" label="Tìm ngân hàng" hint={`Theo tên, mã hoặc BIN. Đang hiện ${shown.length}/${rows.length}.`}>
        {(a) => <input {...a} type="search" className="vf-field" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />}
      </Field>
      {rowError && (
        <p className="vf-err" role="alert">
          {rowError}
        </p>
      )}

      {shown.length === 0 ? (
        <p className="ad-empty">{rows.length === 0 ? "Danh mục đang trống." : "Không có ngân hàng nào khớp."}</p>
      ) : (
        <div className="ad-scroll" role="region" aria-label="Bảng ngân hàng, cuộn ngang được" tabIndex={0}>
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Ngân hàng</th>
                <th scope="col">BIN</th>
                <th scope="col">Mã</th>
                <th scope="col">Mẫu số tài khoản</th>
                <th scope="col">Nhận diện</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((b) => (
                <tr key={b.bin}>
                  <th scope="row">
                    <div className="bk-cell">
                      <BankMark url={b.logo_url} />
                      <div>
                        <button type="button" className="ad-rowbtn ad-name" onClick={() => setEditing({ mode: "edit", bin: b.bin })}>
                          {b.short_name || b.bin}
                          <span className="sr-only">, sửa</span>
                        </button>
                        <span className="ad-sub">{b.name}</span>
                      </div>
                    </div>
                  </th>
                  <td className="ad-num">{b.bin}</td>
                  <td>{b.code}</td>
                  <td className="ad-num">
                    <code>{b.account_no_regex}</code>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="switch"
                      role="switch"
                      aria-checked={b.is_active}
                      aria-label={`Nhận diện ${b.short_name || b.bin}`}
                      disabled={toggling !== null}
                      onClick={() => toggle(b)}
                    >
                      <i />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DetailSheet
        open={editing !== null}
        title={editing?.mode === "edit" ? `Sửa ${current?.short_name ?? editing.bin}` : "Thêm ngân hàng"}
        subtitle={editing?.mode === "edit" ? `BIN ${editing.bin}` : "Ngân hàng mới trong danh mục Napas"}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <BankForm
            key={editing.mode === "edit" ? editing.bin : "new"}
            initial={draftOf(current)}
            editingBin={editing.mode === "edit" ? editing.bin : undefined}
            existingBins={editing.mode === "new" ? new Set(rows.map((b) => b.bin)) : null}
            onDone={(bank) => {
              onSaved(bank, `Đã lưu ${bank.short_name} (BIN ${bank.bin}).`);
              setEditing(null);
            }}
          />
        )}
      </DetailSheet>
    </section>
  );
}

interface FormProps {
  initial: BankDraft;
  editingBin?: string;
  existingBins: Set<string> | null;
  onDone: (bank: BankRow) => void;
}

function BankForm({ initial, editingBin, existingBins, onDone }: FormProps) {
  const [d, setD] = useState<BankDraft>(initial);
  const [errors, setErrors] = useState<Errors<BankField>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sample, setSample] = useState("");
  const [brokenPreview, setBrokenPreview] = useState<string | null>(null);

  const set = <K extends keyof BankDraft>(k: K, v: BankDraft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e = validateBank(d, existingBins);
    const first = BANK_FIELDS.find((k) => e[k]);
    if (first) {
      setErrors(e);
      document.getElementById(`bk-${first}`)?.focus();
      return;
    }
    setBusy(true);
    setFailure(null);
    const sent = toBankPayload(d);
    try {
      onDone(savedRow(await smartGuardApi.admin.saveBank(sent, editingBin), sent));
    } catch (err) {
      setFailure(apiErrorMessage(err, "Chưa lưu được ngân hàng."));
    } finally {
      setBusy(false);
    }
  };

  const text = (k: BankField, label: string, extra: Record<string, unknown> = {}, hint?: string) => (
    <Field id={`bk-${k}`} label={label} error={errors[k]} hint={hint}>
      {(a) => <input {...a} {...extra} className="vf-field" value={d[k]} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );

  const previewLogo = safeLogoUrl(d.logoUrl);
  const match = sample.trim() ? testAccount(d.regex, sample) : null;

  return (
    <form className="ad-sheetform" onSubmit={submit} noValidate aria-busy={busy}>
      {text("bin", "Mã BIN", { inputMode: "numeric", maxLength: 6, readOnly: Boolean(editingBin), autoComplete: "off" }, editingBin ? "Không đổi được BIN của ngân hàng đã có." : undefined)}
      <div className="rp-grid">
        {text("code", "Mã ngân hàng", { autoComplete: "off" })}
        {text("shortName", "Tên ngắn", { autoComplete: "off" })}
      </div>
      {text("name", "Tên đầy đủ", { autoComplete: "off" })}
      {text(
        "logoUrl",
        "Đường dẫn logo (không bắt buộc)",
        { type: "url", autoComplete: "off", spellCheck: false, placeholder: "https://..." },
        "Chỉ nhận đường dẫn bắt đầu bằng https://. Để trống để xóa logo và chỉ hiện tên ngân hàng.",
      )}
      {previewLogo && (
        <div className="bk-preview-row">
          {brokenPreview === previewLogo ? (
            <p className="vf-muted">Chưa tải được ảnh từ đường dẫn này. Ngân hàng vẫn sẽ hiện bằng tên.</p>
          ) : (
            <>
              <img
                src={previewLogo}
                alt="Xem trước logo ngân hàng"
                width={36}
                height={36}
                className="bk-preview"
                referrerPolicy="no-referrer"
                onError={() => setBrokenPreview(previewLogo)}
              />
              <span className="vf-muted">Xem trước logo</span>
            </>
          )}
        </div>
      )}
      {text(
        "regex",
        "Biểu thức nhận diện số tài khoản",
        { autoComplete: "off", spellCheck: false },
        "Bắt đầu bằng ^, kết thúc bằng $. Ví dụ ^[0-9]{9,15}$ cho số gồm 9 đến 15 chữ số.",
      )}
      <Field id="bk-sample" label="Thử với một số tài khoản (không lưu)">
        {(a) => <input {...a} className="vf-field" inputMode="numeric" value={sample} onChange={(e) => setSample(e.target.value)} autoComplete="off" />}
      </Field>
      {match !== null && (
        <p className="vf-muted" role="status">
          {match ? "Khớp: số này được nhận diện là của ngân hàng." : "Không khớp với biểu thức."}
        </p>
      )}
      <label className="rp-agree">
        <input type="checkbox" checked={d.napas} onChange={(e) => set("napas", e.target.checked)} />
        Hỗ trợ chuyển khoản nhanh Napas
      </label>
      <label className="rp-agree">
        <input type="checkbox" checked={d.active} onChange={(e) => set("active", e.target.checked)} />
        Đang dùng để nhận diện số tài khoản
      </label>
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy}>
          {busy ? "Đang lưu…" : "Lưu ngân hàng"}
        </button>
      </div>
    </form>
  );
}
