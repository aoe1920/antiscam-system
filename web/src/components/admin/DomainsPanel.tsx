"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Plus, RefreshCw } from "lucide-react";
import DetailSheet from "@/components/overview/DetailSheet";
import Field from "@/components/ui/Field";
import Segmented from "@/components/ui/Segmented";
import StatusTag from "@/components/admin/StatusTag";
import { shortTime } from "@/lib/admin";
import { apiErrorMessage } from "@/lib/apiError";
import {
  DOMAIN_CHECK_LIMIT,
  LIVE_FILTERS,
  LIVE_STATUS_INFO,
  MALICIOUS_PAGE_SIZE,
  OFFICIAL_NOTE_MAX,
  addOfficialDomain,
  checkDomainNotice,
  checkMaliciousDomains,
  filterOfficialDomains,
  listMaliciousDomains,
  listOfficialDomains,
  sortOfficialDomains,
  threatDetail,
  updateOfficialDomain,
  type LiveFilter,
  type MaliciousDomainRow,
  type OfficialDomainRow,
} from "@/lib/domains";

type Load<T> = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: T };
type Editing = { mode: "new" } | { mode: "edit"; domain: string } | null;

const SEARCH_DELAY_MS = 300;

interface Props {
  onDone: (message: string, bad?: boolean) => void;
}

export default function DomainsPanel({ onDone }: Props) {
  const [official, setOfficial] = useState<Load<OfficialDomainRow[]>>({ state: "loading" });
  const [officialQuery, setOfficialQuery] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [officialError, setOfficialError] = useState<string | null>(null);

  const [malicious, setMalicious] = useState<Load<{ items: MaliciousDomainRow[]; total: number }>>({ state: "loading" });
  const [malQuery, setMalQuery] = useState("");
  const [liveFilter, setLiveFilter] = useState<LiveFilter>("ALL");
  const [loadingMore, setLoadingMore] = useState(false);
  const [checking, setChecking] = useState(false);
  const malReq = useRef(0);
  const malFirstLoad = useRef(true);

  const loadOfficial = useCallback(() => {
    setOfficial({ state: "loading" });
    setOfficialError(null);
    listOfficialDomains()
      .then((rows) => setOfficial({ state: "ready", data: rows }))
      .catch((err) => setOfficial({ state: "error", message: apiErrorMessage(err, "Chưa tải được danh sách trang chính thức.") }));
  }, []);

  const loadMalicious = useCallback(async (keyword: string, liveStatus: LiveFilter, offset = 0, append = false) => {
    const id = ++malReq.current;
    if (append) setLoadingMore(true);
    else setMalicious({ state: "loading" });
    try {
      const page = await listMaliciousDomains({
        keyword,
        liveStatus,
        limit: MALICIOUS_PAGE_SIZE,
        offset,
      });
      if (id !== malReq.current) return;
      setMalicious((prev) => {
        if (append && prev.state === "ready") {
          const seen = new Set(prev.data.items.map((item) => item.domain));
          const extra = page.items.filter((item) => !seen.has(item.domain));
          return { state: "ready", data: { items: [...prev.data.items, ...extra], total: page.total } };
        }
        return { state: "ready", data: page };
      });
    } catch (err) {
      if (id !== malReq.current) return;
      const message = apiErrorMessage(err, "Chưa tải được danh sách tên miền lừa đảo.");
      if (append) onDone(message, true);
      else setMalicious({ state: "error", message });
    } finally {
      if (id === malReq.current && append) setLoadingMore(false);
    }
  }, [onDone]);

  useEffect(() => {
    loadOfficial();
  }, [loadOfficial]);

  useEffect(() => {
    if (malFirstLoad.current) {
      malFirstLoad.current = false;
      loadMalicious(malQuery, liveFilter, 0, false);
      return;
    }
    const timer = window.setTimeout(() => loadMalicious(malQuery, liveFilter, 0, false), malQuery.trim() ? SEARCH_DELAY_MS : 0);
    return () => window.clearTimeout(timer);
  }, [loadMalicious, malQuery, liveFilter]);

  const shownOfficial = useMemo(
    () => (official.state === "ready" ? filterOfficialDomains(official.data, officialQuery) : []),
    [official, officialQuery],
  );
  const current =
    editing?.mode === "edit" && official.state === "ready"
      ? official.data.find((row) => row.domain === editing.domain)
      : undefined;

  const upsertOfficial = (saved: OfficialDomainRow) => {
    setOfficial((prev) => {
      if (prev.state !== "ready") return { state: "ready", data: [saved] };
      const others = prev.data.filter((row) => row.domain !== saved.domain);
      return { state: "ready", data: sortOfficialDomains([...others, saved]) };
    });
  };

  const toggleOfficial = async (row: OfficialDomainRow) => {
    if (toggling) return;
    setToggling(row.domain);
    setOfficialError(null);
    const nextActive = !row.is_active;
    try {
      const saved = await updateOfficialDomain(row.domain, { is_active: nextActive });
      upsertOfficial(saved);
      onDone(
        nextActive
          ? `Đã bật lại ${saved.domain} làm trang chính thức.`
          : `Đã gỡ ${saved.domain} khỏi danh sách trang chính thức.`,
      );
    } catch (err) {
      setOfficialError(apiErrorMessage(err, `Chưa đổi được trạng thái ${row.domain}.`));
    } finally {
      setToggling(null);
    }
  };

  const runCheck = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const results = await checkMaliciousDomains(DOMAIN_CHECK_LIMIT);
      onDone(checkDomainNotice(results));
      await loadMalicious(malQuery, liveFilter, 0, false);
    } catch (err) {
      onDone(apiErrorMessage(err, "Chưa kiểm tra được tình trạng tên miền lừa đảo."), true);
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <section className="ad-panel" aria-labelledby="ad-official-title">
        <div className="ad-bar">
          <h2 id="ad-official-title" className="ad-title">
            Trang chính thức
          </h2>
          <button type="button" className="ad-sync" onClick={() => setEditing({ mode: "new" })} data-drop>
            <Plus size={16} aria-hidden="true" />
            Thêm trang chính thức
          </button>
        </div>
        <p className="ad-empty">
          Thay đổi có tác dụng trong khoảng 1 phút và áp dụng cho cả trang con. Không thêm tên miền nhiều người dùng chung.
        </p>

        {official.state === "loading" && <p className="ad-empty">Đang tải danh sách trang chính thức…</p>}
        {official.state === "error" && (
          <p className="vf-err" role="alert">
            {official.message}{" "}
            <button type="button" className="vf-link" onClick={loadOfficial}>
              Thử lại
            </button>
          </p>
        )}

        {official.state === "ready" && (
          <>
            <Field
              id="ad-official-q"
              label="Tìm trang chính thức"
              hint={`Đang hiện ${shownOfficial.length}/${official.data.length} tên miền.`}
            >
              {(a) => (
                <input
                  {...a}
                  type="search"
                  className="vf-field"
                  value={officialQuery}
                  onChange={(e) => setOfficialQuery(e.target.value)}
                  autoComplete="off"
                />
              )}
            </Field>
            {officialError && (
              <p className="vf-err" role="alert">
                {officialError}
              </p>
            )}
            {shownOfficial.length === 0 ? (
              <p className="ad-empty">
                {official.data.length === 0 ? "Chưa có trang chính thức nào." : "Không có tên miền nào khớp."}
              </p>
            ) : (
              <div className="ad-scroll" role="region" aria-label="Bảng trang chính thức, cuộn ngang được" tabIndex={0}>
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th scope="col">Tên miền</th>
                      <th scope="col">Nguồn</th>
                      <th scope="col">Cập nhật</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Áp dụng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownOfficial.map((row) => (
                      <tr key={row.domain}>
                        <th scope="row">
                          <button
                            type="button"
                            className="ad-rowbtn ad-name"
                            onClick={() => setEditing({ mode: "edit", domain: row.domain })}
                          >
                            {row.domain}
                            <span className="sr-only">, sửa</span>
                          </button>
                          {row.note && <span className="ad-sub">{row.note}</span>}
                        </th>
                        <td>{row.built_in ? "Có sẵn" : "Đã thêm"}</td>
                        <td className="ad-num">{row.updated_at ? shortTime(row.updated_at) : "Mặc định"}</td>
                        <td>
                          <StatusTag
                            label={row.is_active ? "Đang áp dụng" : "Đã gỡ"}
                            tone={row.is_active ? "ok" : "info"}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="switch"
                            role="switch"
                            aria-checked={row.is_active}
                            aria-label={`Áp dụng trang chính thức ${row.domain}`}
                            disabled={toggling !== null}
                            onClick={() => toggleOfficial(row)}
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
          </>
        )}

        <DetailSheet
          open={editing !== null}
          title={editing?.mode === "edit" ? `Sửa ${editing.domain}` : "Thêm trang chính thức"}
          subtitle={
            editing?.mode === "edit"
              ? current?.built_in
                ? "Tên miền có sẵn trong hệ thống"
                : "Tên miền do quản trị viên thêm"
              : "Có tác dụng trong khoảng 1 phút"
          }
          onClose={() => setEditing(null)}
        >
          {editing?.mode === "new" && (
            <AddOfficialForm
              onSaved={(saved) => {
                upsertOfficial(saved);
                onDone(`Đã thêm ${saved.domain} vào danh sách trang chính thức.`);
                setEditing(null);
              }}
            />
          )}
          {editing?.mode === "edit" && current && (
            <EditOfficialForm
              key={current.domain}
              row={current}
              onSaved={(saved) => {
                upsertOfficial(saved);
                onDone(
                  saved.is_active
                    ? `Đã lưu thay đổi cho ${saved.domain}.`
                    : `Đã gỡ ${saved.domain} khỏi danh sách trang chính thức.`,
                );
                setEditing(null);
              }}
            />
          )}
        </DetailSheet>
      </section>

      <section className="ad-panel" aria-labelledby="ad-malicious-title">
        <div className="ad-bar">
          <h2 id="ad-malicious-title" className="ad-title">
            Tên miền lừa đảo
          </h2>
          <button type="button" className="ad-sync" onClick={runCheck} disabled={checking} data-drop>
            <RefreshCw size={16} aria-hidden="true" className={checking ? "animate-spin" : undefined} />
            {checking ? "Đang kiểm tra…" : "Kiểm tra hoạt động"}
          </button>
        </div>
        <p className="ad-empty">
          Tên miền ngừng hoạt động vẫn được giữ trong danh sách cảnh báo để người dùng không bị lừa nếu trang mở lại. Mỗi lượt kiểm tra tối đa {DOMAIN_CHECK_LIMIT} tên miền lâu chưa kiểm nhất.
        </p>

        <div className="ad-bar">
          <Field id="ad-mal-q" label="Tìm tên miền lừa đảo">
            {(a) => (
              <input
                {...a}
                type="search"
                className="vf-field"
                value={malQuery}
                onChange={(e) => setMalQuery(e.target.value)}
                autoComplete="off"
              />
            )}
          </Field>
          <Segmented options={LIVE_FILTERS} value={liveFilter} onChange={setLiveFilter} label="Lọc theo tình trạng" />
        </div>

        {malicious.state === "loading" && <p className="ad-empty">Đang tải danh sách tên miền lừa đảo…</p>}
        {malicious.state === "error" && (
          <p className="vf-err" role="alert">
            {malicious.message}{" "}
            <button type="button" className="vf-link" onClick={() => loadMalicious(malQuery, liveFilter, 0, false)}>
              Thử lại
            </button>
          </p>
        )}

        {malicious.state === "ready" && (
          <>
            {malicious.data.items.length === 0 ? (
              <p className="ad-empty">
                {malQuery.trim() || liveFilter !== "ALL"
                  ? "Không có tên miền lừa đảo nào khớp."
                  : "Chưa có tên miền lừa đảo nào trong danh sách."}
              </p>
            ) : (
              <>
                <p className="ad-empty">
                  Đang hiện {malicious.data.items.length}/{malicious.data.total} tên miền.
                </p>
                <div className="ad-scroll" role="region" aria-label="Bảng tên miền lừa đảo, cuộn ngang được" tabIndex={0}>
                  <table className="ad-table">
                    <thead>
                      <tr>
                        <th scope="col">Tên miền</th>
                        <th scope="col">Tình trạng</th>
                        <th scope="col">Lần kiểm cuối</th>
                      </tr>
                    </thead>
                    <tbody>
                      {malicious.data.items.map((row) => {
                        const info = LIVE_STATUS_INFO[row.live_status];
                        const detail = threatDetail(row);
                        return (
                          <tr key={row.domain}>
                            <th scope="row">
                              {row.domain}
                              {detail && <span className="ad-sub">{detail}</span>}
                            </th>
                            <td>
                              <StatusTag label={info.label} tone={info.tone} />
                            </td>
                            <td className="ad-num">{row.last_checked_at ? shortTime(row.last_checked_at) : "Chưa có"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {malicious.data.items.length < malicious.data.total && (
                  <button
                    type="button"
                    className="vf-more"
                    disabled={loadingMore}
                    onClick={() => loadMalicious(malQuery, liveFilter, malicious.data.items.length, true)}
                  >
                    {loadingMore ? "Đang tải…" : "Xem thêm tên miền"}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </section>
    </>
  );
}

function AddOfficialForm({ onSaved }: { onSaved: (row: OfficialDomainRow) => void }) {
  const [domain, setDomain] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    if (!domain.trim()) {
      setError("Hãy nhập tên miền hoặc đường dẫn.");
      document.getElementById("dm-domain")?.focus();
      return;
    }
    setError(null);
    setFailure(null);
    setBusy(true);
    try {
      onSaved(await addOfficialDomain(domain, note));
    } catch (err) {
      setFailure(apiErrorMessage(err, "Chưa thêm được trang chính thức."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ad-sheetform" onSubmit={submit} noValidate aria-busy={busy}>
      <Field
        id="dm-domain"
        label="Tên miền hoặc đường dẫn"
        error={error ?? undefined}
        hint="Ví dụ: vietcombank.com.vn hoặc https://www.vietcombank.com.vn"
      >
        {(a) => (
          <input
            {...a}
            className="vf-field"
            value={domain}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setDomain(e.target.value);
              if (error) setError(null);
            }}
          />
        )}
      </Field>
      <Field id="dm-note" label="Ghi chú (không bắt buộc)" hint={`Tối đa ${OFFICIAL_NOTE_MAX} ký tự.`}>
        {(a) => (
          <input
            {...a}
            className="vf-field"
            value={note}
            maxLength={OFFICIAL_NOTE_MAX}
            autoComplete="off"
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy}>
          {busy ? "Đang thêm…" : "Thêm trang chính thức"}
        </button>
      </div>
    </form>
  );
}

function EditOfficialForm({ row, onSaved }: { row: OfficialDomainRow; onSaved: (row: OfficialDomainRow) => void }) {
  const [note, setNote] = useState(row.note);
  const [active, setActive] = useState(row.is_active);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    setFailure(null);
    setBusy(true);
    try {
      onSaved(await updateOfficialDomain(row.domain, { is_active: active, note: note.trim() }));
    } catch (err) {
      setFailure(apiErrorMessage(err, "Chưa lưu được thay đổi."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ad-sheetform" onSubmit={submit} noValidate aria-busy={busy}>
      <Field id="dm-edit-domain" label="Tên miền">
        {(a) => <input {...a} className="vf-field" value={row.domain} readOnly />}
      </Field>
      <Field id="dm-edit-note" label="Ghi chú" hint={`Tối đa ${OFFICIAL_NOTE_MAX} ký tự.`}>
        {(a) => (
          <input
            {...a}
            className="vf-field"
            value={note}
            maxLength={OFFICIAL_NOTE_MAX}
            autoComplete="off"
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      <label className="rp-agree">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Đang áp dụng là trang chính thức
      </label>
      <p className="vf-muted">Bỏ chọn để gỡ tên miền khỏi danh sách trang chính thức. Có thể bật lại sau.</p>
      {failure && (
        <p className="vf-err" role="alert">
          {failure}
        </p>
      )}
      <div className="vf-actions">
        <button type="submit" className="vf-go" disabled={busy}>
          {busy ? "Đang lưu…" : "Lưu thay đổi"}
        </button>
      </div>
    </form>
  );
}
