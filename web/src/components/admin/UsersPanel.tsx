"use client";

import { useCallback, useEffect, useState } from "react";
import DetailSheet from "@/components/overview/DetailSheet";
import Field from "@/components/ui/Field";
import StatusTag from "./StatusTag";
import UserStatusForm from "./UserStatusForm";
import { shortTime } from "@/lib/admin";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { ACCOUNT_STATUS, ROLE_LABEL, USERS_PER_PAGE, toUserPage, untilText, type UserPage, type UserRow } from "@/lib/users";
import { USER_STATUS, type UserStatus } from "@/lib/userStatus";

const TYPING_PAUSE = 300;

interface Search {
  text: string;
  status: string;
  page: number;
}

export default function UsersPanel({ onDone }: { onDone: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ text: "", status: "", page: 1 });
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<UserPage | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const text = query.trim();
    const t = setTimeout(() => setSearch((s) => (s.text === text ? s : { ...s, text, page: 1 })), TYPING_PAUSE);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    smartGuardApi.admin
      .users(search.text, search.status, search.page, USERS_PER_PAGE)
      .then((d) => {
        if (!live) return;
        setData(toUserPage(d));
        setFailure(null);
      })
      .catch((err) => {
        if (live) setFailure(apiErrorMessage(err, "Chưa tải được danh sách tài khoản."));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [search, attempt]);

  const open = data?.items.find((u) => u.user_id === openId) ?? null;
  const close = useCallback(() => setOpenId(null), []);

  const showPhone = async (u: UserRow) => {
    setPhoneError(null);
    try {
      const { phone } = await smartGuardApi.admin.userPhone(u.user_id);
      setPhones((p) => ({ ...p, [u.user_id]: phone }));
    } catch (err) {
      setPhoneError(apiErrorMessage(err, "Chưa xem được số điện thoại."));
    }
  };

  const changed = (u: UserRow, status: UserStatus, until: string | null) => {
    setData((d) => d && { ...d, items: d.items.map((x) => (x.user_id === u.user_id ? { ...x, status, suspended_until: until } : x)) });
    close();
    const done = USER_STATUS.find((s) => s.id === status)?.done;
    onDone(`${u.full_name || u.phone_masked}: ${done}${status === "suspended" ? ` ${untilText(until)}` : ""}.`);
  };

  return (
    <section className="ad-panel" aria-labelledby="ad-users-title" aria-busy={loading}>
      <h2 id="ad-users-title" className="ad-title">
        Tài khoản người dùng
      </h2>
      <div className="rp-grid">
        <Field id="us-q" label="Tìm tài khoản" hint="Theo tên hoặc số điện thoại.">
          {(a) => <input {...a} type="search" className="vf-field" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />}
        </Field>
        <Field id="us-filter" label="Trạng thái">
          {(a) => (
            <select {...a} className="vf-field" value={search.status} onChange={(e) => setSearch((s) => ({ ...s, status: e.target.value, page: 1 }))}>
              <option value="">Tất cả</option>
              {Object.entries(ACCOUNT_STATUS).map(([id, s]) => (
                <option key={id} value={id}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {phoneError && (
        <p className="vf-err" role="alert">
          {phoneError}
        </p>
      )}

      {failure ? (
        <p className="vf-err" role="alert">
          {failure}{" "}
          <button type="button" className="vf-link" onClick={() => setAttempt((n) => n + 1)}>
            Thử lại
          </button>
        </p>
      ) : !data ? (
        <p className="ad-empty">Đang tải…</p>
      ) : data.items.length === 0 ? (
        <p className="ad-empty">Không có tài khoản nào khớp.</p>
      ) : (
        <div className="ad-scroll" role="region" aria-label="Bảng tài khoản, cuộn ngang được" tabIndex={0}>
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Tài khoản</th>
                <th scope="col">Số điện thoại</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Tạo lúc</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u) => {
                const name = u.full_name || u.phone_masked;
                return (
                  <tr key={u.user_id}>
                    <th scope="row">
                      {name}
                      <span className="ad-sub">{ROLE_LABEL[u.role] ?? u.role}</span>
                    </th>
                    <td className="ad-num">
                      {phones[u.user_id] ?? (
                        <>
                          {u.phone_masked}{" "}
                          <button type="button" className="ad-rowbtn ad-name" onClick={() => void showPhone(u)}>
                            Xem số
                            <span className="sr-only"> của {name}</span>
                          </button>
                        </>
                      )}
                    </td>
                    <td>
                      <StatusTag {...ACCOUNT_STATUS[u.status]} />
                      {u.status === "suspended" && u.suspended_until && <span className="ad-sub">{untilText(u.suspended_until)}</span>}
                    </td>
                    <td className="ad-num">{shortTime(u.created_at ?? undefined)}</td>
                    <td>
                      {u.is_me ? (
                        <span className="ad-sub">Tài khoản của bạn</span>
                      ) : (
                        <button type="button" className="ad-rowbtn ad-name" onClick={() => setOpenId(u.user_id)}>
                          {u.status === "active" ? "Khóa" : "Mở khóa"}
                          <span className="sr-only"> {name}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && !failure && (
        <div className="ad-pages">
          <p className="vf-muted" role="status">
            {data.total} tài khoản, trang {search.page}/{data.pages}
          </p>
          <button type="button" className="vf-paste" disabled={search.page <= 1 || loading} onClick={() => setSearch((s) => ({ ...s, page: s.page - 1 }))}>
            Trang trước
          </button>
          <button
            type="button"
            className="vf-paste"
            disabled={search.page >= data.pages || loading}
            onClick={() => setSearch((s) => ({ ...s, page: s.page + 1 }))}
          >
            Trang sau
          </button>
        </div>
      )}

      <DetailSheet
        open={open !== null}
        title={open?.full_name || open?.phone_masked || ""}
        subtitle={open ? `${open.phone_masked}, ${ACCOUNT_STATUS[open.status].label.toLowerCase()}` : undefined}
        onClose={close}
      >
        {open && <UserStatusForm key={open.user_id} user={open} onDone={(status, until) => changed(open, status, until)} />}
      </DetailSheet>
    </section>
  );
}
