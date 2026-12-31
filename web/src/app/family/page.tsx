"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import HistoryAccess from "@/components/family/HistoryAccess";
import MemberList from "@/components/family/MemberList";
import InviteForm from "@/components/family/InviteForm";
import MyCode from "@/components/family/MyCode";
import SharedHistory from "@/components/family/SharedHistory";
import MoreMenu, { type MoreMenuHandle } from "@/components/ui/MoreMenu";
import Segmented from "@/components/ui/Segmented";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { initialsOf } from "@/lib/auth";
import { memberTitle, nextOwner, toFamilyAlerts, toFamilyView, type FamilyAlert, type FamilyInvite, type FamilyMember, type FamilyView } from "@/lib/family";
import { formatPhone } from "@/lib/phone";
import { formatScore } from "@/lib/risk";
import { normalizePhone } from "@/lib/verifyInput";
import { useSession } from "@/lib/useSession";

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; view: FamilyView; alerts: FamilyAlert[] | null };

const LOAD_FAILED = "Chưa tải được thông tin gia đình.";

const display = (m: { name: string | null; phone: string }) => (m.name ? m.name : formatPhone(memberTitle(m)));
function countText(members: FamilyMember[]): string {
  const active = members.filter((m) => m.status === "active").length;
  const pending = members.length - active;
  return pending > 0 ? `${active} thành viên · ${pending} lời mời đang chờ` : `${active} thành viên`;
}
const pad = (n: number) => String(n).padStart(2, "0");
const when = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;

export default function FamilyPage() {
  const session = useSession();
  const me = session ? normalizePhone(session.user.phone) : null;
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [panel, setPanel] = useState<"invite" | "leave" | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [start, setStart] = useState<"invite" | "code">("invite");
  const menu = useRef<MoreMenuHandle>(null);
  const sentHead = useRef<HTMLHeadingElement>(null);
  const closePanel = () => {
    setPanel(null);
    setSent(null);
    menu.current?.focus();
  };

  useEffect(() => {
    if (sent) sentHead.current?.focus();
  }, [sent]);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++request.current;
    if (!me) return;
    const [view, alerts] = await Promise.allSettled([smartGuardApi.family.get(me), smartGuardApi.family.alerts(me)]);
    if (id !== request.current) return;
    if (view.status === "rejected") {
      const message = apiErrorMessage(view.reason, LOAD_FAILED);
      setLoad((shown) => (shown.state === "ready" ? shown : { state: "error", message }));
      return;
    }
    setLoad({ state: "ready", view: toFamilyView(view.value), alerts: alerts.status === "fulfilled" ? toFamilyAlerts(alerts.value) : null });
  }, [me]);

  useEffect(() => {
    setLoad({ state: "loading" });
    setNotice(null);
    setPanel(null);
    setSent(null);
    refresh();
  }, [refresh]);
  useAutoRefresh(refresh, !!me && !busy);

  const act = async (job: () => Promise<unknown>, done: string, failed: string): Promise<boolean> => {
    setNotice(null);
    setBusy(true);
    try {
      await job();
      setNotice({ text: done });
      await refresh();
      return true;
    } catch (err) {
      setNotice({ text: apiErrorMessage(err, failed), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!session || !me) {
    return (
      <div className="vf-stage">
        <h1 className="sr-only">Gia đình</h1>
        <section className="rp-card frost fm-gate">
          <h2 className="rp-head">Gia đình</h2>
          <p className="vf-muted">
            Đăng nhập để tạo gia đình trên SmartGuard. Khi một người gặp số điện thoại hoặc tài khoản lừa đảo nguy hiểm, cả nhà nhận được cảnh báo ngay.
          </p>
          <div className="vf-actions">
            <Link href="/login?next=/family" className="vf-go" data-drop>
              Đăng nhập
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const view = load.state === "ready" ? load.view : null;
  const family = view?.family ?? null;
  const heir = family ? nextOwner(family) : null;
  const leaveText = !family
    ? ""
    : family.isOwner
      ? heir
        ? `Rời gia đình? Quyền chủ gia đình sẽ chuyển cho ${display(heir)}.`
        : "Rời gia đình? Gia đình sẽ giải tán và các lời mời đang chờ bị huỷ."
      : "Rời gia đình? Bạn sẽ không còn nhận và gửi cảnh báo cho cả nhà.";

  const openInvite = () => {
    setSent(null);
    setPanel("invite");
  };
  const openLeave = () => {
    setSent(null);
    setPanel("leave");
  };
  const invite = async (phone: string): Promise<string | null> => {
    setNotice(null);
    try {
      await smartGuardApi.family.invite(me, phone);
    } catch (err) {
      return apiErrorMessage(err, "Gửi lời mời không thành công.");
    }
    setSent(phone);
    await refresh();
    return null;
  };

  const inviteByCode = async (code: string): Promise<string | null> => {
    setNotice(null);
    let phone: string;
    try {
      phone = (await smartGuardApi.family.inviteByCode(me, code)).member_phone;
    } catch (err) {
      return apiErrorMessage(err, "Chưa mời được bằng mã này.");
    }
    setSent(phone);
    await refresh();
    return null;
  };
  const relatives = family?.members.filter((m) => !m.isMe && m.status === "active") ?? [];
  const sharing = relatives.filter((m) => m.sharesWithMe);

  const inviterOf = (i: FamilyInvite) => (i.ownerName ? i.ownerName : formatPhone(i.ownerPhone));

  return (
    <div className="vf-stage">
      <h1 className="sr-only">Gia đình</h1>
      {notice && (
        <p className={notice.error ? "vf-err fm-notice" : "fm-notice"} role={notice.error ? "alert" : "status"}>
          {notice.text}
        </p>
      )}

      {load.state === "loading" && <p className="vf-muted">Đang tải thông tin gia đình…</p>}
      {load.state === "error" && (
        <section className="rp-card rp-card-compact frost" role="alert">
          <p className="vf-err">{load.message}</p>
          <button type="button" className="rp-back" onClick={refresh}>
            Thử lại
          </button>
        </section>
      )}

      {view && view.invites.length > 0 && (
        <section className="rp-card frost fm-invites" aria-labelledby="fm-requests">
          <h2 id="fm-requests" className="rp-head">
            Lời mời vào gia đình
          </h2>
          {family && <p className="vf-muted">Bạn đang ở một gia đình khác. Rời gia đình hiện tại trước khi đồng ý lời mời mới.</p>}
          <ul className="fm-list" aria-label="Lời mời đang chờ">
            {view.invites.map((i) => (
              <li key={i.familyId} className="fm-item" data-pending="">
                <span className="fm-avatar" aria-hidden="true">
                  {i.ownerName ? initialsOf(i.ownerName) : i.ownerPhone.slice(-2)}
                </span>
                <span className="fm-who">
                  <b>{inviterOf(i)} mời bạn vào gia đình</b>
                  <span className="fm-sub">
                    {i.memberCount} thành viên
                    {i.invitedByPhone && i.invitedByPhone !== i.ownerPhone ? ` · do ${i.invitedByName ?? formatPhone(i.invitedByPhone)} mời` : ""}
                  </span>
                </span>
                <span className="fm-acts">
                  <button
                    type="button"
                    className="fm-btn"
                    data-primary=""
                    disabled={busy || !!family}
                    aria-label={`Đồng ý lời mời của ${inviterOf(i)}`}
                    onClick={() => act(() => smartGuardApi.family.respond(me, i.familyId, true), `Bạn đã vào gia đình của ${inviterOf(i)}.`, "Chưa vào được gia đình.")}
                  >
                    Đồng ý
                  </button>
                  <button
                    type="button"
                    className="fm-btn"
                    disabled={busy}
                    aria-label={`Từ chối lời mời của ${inviterOf(i)}`}
                    onClick={() => act(() => smartGuardApi.family.respond(me, i.familyId, false), "Đã từ chối lời mời.", "Chưa từ chối được lời mời.")}
                  >
                    Từ chối
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view && (sent || panel === "invite") && (
        <section className="rp-card frost fm-invite-card" aria-labelledby={sent ? "fm-sent-title" : "fm-invite-card-title"}>
          {sent ? (
            <div className="fm-sent" role="status">
              <span className="fm-check" aria-hidden="true">
                <Check size={30} strokeWidth={2.6} />
              </span>
              <h2 id="fm-sent-title" ref={sentHead} tabIndex={-1} className="rp-head">
                Đã gửi lời mời
              </h2>
              <p className="vf-muted">
                Lời mời đã tới <b>{formatPhone(sent)}</b>. Người thân mở tab Gia đình trên web hoặc app SmartGuard để đồng ý.
              </p>
              <div className="fm-sent-acts">
                <button type="button" className="fm-btn" onClick={openInvite}>
                  Mời thêm người khác
                </button>
                <button type="button" className="fm-btn" data-primary="" onClick={closePanel}>
                  Xong
                </button>
              </div>
            </div>
          ) : (
            <>
              <h2 id="fm-invite-card-title" className="rp-head">
                Mời thêm người thân
              </h2>
              {family && <InviteForm myPhone={me} family={family} onInvite={invite} onCode={inviteByCode} onCancel={closePanel} labelledBy="fm-invite-card-title" />}
            </>
          )}
        </section>
      )}

      {view && (
        <section className="rp-card frost" aria-labelledby="fm-family">
          <div className="fm-head">
            <div>
              <h2 id="fm-family" className="rp-head">
                Gia đình của tôi
              </h2>
              {family && <p className="fm-count">{countText(family.members)}</p>}
            </div>
            {family && (
              <MoreMenu
                ref={menu}
                label="Tác vụ gia đình"
                items={[
                  ...(family.isOwner ? [{ label: "Mời thêm người thân", onSelect: () => openInvite() }] : []),
                  { label: "Rời gia đình", tone: "no" as const, onSelect: () => openLeave() },
                ]}
                note={family.isOwner ? undefined : "Chỉ chủ gia đình mới mời thêm người."}
              />
            )}
          </div>
          <p className="vf-muted">
            {family
              ? "Khi một người gặp đối tượng lừa đảo nguy hiểm, tất cả thành viên còn lại đều nhận được cảnh báo."
              : "Bạn chưa có gia đình. Hãy mời người thân, hoặc đưa mã của bạn để người thân mời. Khi một người gặp đối tượng nguy hiểm, cả nhà đều được báo."}
          </p>
          {family && panel === "leave" && (
            <div className="fm-leave" role="group" aria-label="Xác nhận rời gia đình">
              <span className="fm-ask">{leaveText}</span>
              <button
                type="button"
                className="fm-btn"
                data-tone="no"
                autoFocus
                disabled={busy}
                onClick={async () => {
                  if (await act(() => smartGuardApi.family.leave(me), "Bạn đã rời gia đình.", "Chưa rời được gia đình.")) setPanel(null);
                }}
              >
                Rời gia đình
              </button>
              <button type="button" className="fm-btn" onClick={closePanel}>
                Thôi
              </button>
            </div>
          )}
          {!family && !sent && (
            <Segmented
              options={[
                { id: "invite", label: "Mời người thân" },
                { id: "code", label: "Mã của tôi" },
              ]}
              value={start}
              onChange={setStart}
              label="Cách vào gia đình"
            />
          )}
          {!family && !sent && start === "invite" && <InviteForm myPhone={me} family={null} onInvite={invite} onCode={inviteByCode} />}
          {!family && !sent && start === "code" && <MyCode phone={me} />}
          {family && (
            <MemberList
              members={family.members}
              iAmOwner={family.isOwner}
              onMute={(m, muted) =>
                act(
                  () => smartGuardApi.family.mute(me, m.phone, muted),
                  muted ? `Đã tắt thông báo từ ${display(m)}.` : `Đã bật lại thông báo từ ${display(m)}.`,
                  "Chưa đổi được cài đặt thông báo.",
                )
              }
              onRemove={(m) =>
                act(
                  () => smartGuardApi.family.remove(me, m.phone),
                  m.status === "pending" ? `Đã rút lời mời gửi ${display(m)}.` : `Đã mời ${display(m)} ra khỏi gia đình.`,
                  "Chưa thực hiện được.",
                )
              }
            />
          )}
        </section>
      )}

      {relatives.length > 0 && (
        <HistoryAccess
          members={relatives}
          onShare={(m, allowed) =>
            act(
              () => smartGuardApi.family.shareHistory(me, m.phone, allowed),
              allowed ? `${display(m)} đã xem được lịch sử cảnh báo của bạn.` : `${display(m)} không còn xem được lịch sử cảnh báo của bạn.`,
              "Chưa đổi được quyền xem lịch sử.",
            )
          }
        />
      )}
      {sharing.length > 0 && <SharedHistory myPhone={me} members={sharing} />}

      {view && family && (
        <section className="rp-card frost" aria-labelledby="fm-alerts">
          <h2 id="fm-alerts" className="rp-head">
            Cảnh báo gần đây
          </h2>
          {load.state === "ready" && load.alerts === null && <p className="vf-muted">Chưa tải được cảnh báo gần đây.</p>}
          {load.state === "ready" && load.alerts?.length === 0 && <p className="vf-muted">Chưa có cảnh báo nào từ người thân.</p>}
          {load.state === "ready" && load.alerts && load.alerts.length > 0 && (
            <ul className="fm-alerts" aria-label="Cảnh báo gần đây của gia đình">
              {load.alerts.map((a) => (
                <li key={a.id} className="fm-alert">
                  <b>{display(a)}</b> gặp đối tượng nguy hiểm <span className="fm-entity">{/^0\d{9,10}$/.test(a.entity) ? formatPhone(a.entity) : a.entity}</span>
                  {a.score !== null && <span className="fm-sub"> · điểm tín nhiệm {formatScore(a.score)}/100</span>}
                  {a.at && <time dateTime={a.at.toISOString()}>{when(a.at)}</time>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
