"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import MemberList from "@/components/family/MemberList";
import InviteForm from "@/components/family/InviteForm";
import MoreMenu, { type MoreMenuHandle } from "@/components/ui/MoreMenu";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { memberTitle, nextOwner, toFamilyView, type FamilyInvite, type FamilyMember, type FamilyView } from "@/lib/family";
import { formatPhone } from "@/lib/phone";
import { normalizePhone } from "@/lib/verifyInput";
import { useSession } from "@/lib/useSession";

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; view: FamilyView };

const LOAD_FAILED = "Chưa tải được thông tin gia đình.";

const display = (m: { name: string | null; phone: string }) => (m.name ? m.name : formatPhone(memberTitle(m)));
function countText(members: FamilyMember[]): string {
  const active = members.filter((m) => m.status === "active").length;
  const pending = members.length - active;
  return pending > 0 ? `${active} thành viên · ${pending} lời mời đang chờ` : `${active} thành viên`;
}

export default function FamilyPage() {
  const session = useSession();
  const me = session ? normalizePhone(session.user.phone) : null;
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [panel, setPanel] = useState<"invite" | "leave" | null>(null);
  const menu = useRef<MoreMenuHandle>(null);
  const closePanel = () => {
    setPanel(null);
    menu.current?.focus();
  };
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!me) return;
    try {
      setLoad({ state: "ready", view: toFamilyView(await smartGuardApi.family.get(me)) });
    } catch (err) {
      setLoad({ state: "error", message: apiErrorMessage(err, LOAD_FAILED) });
    }
  }, [me]);

  useEffect(() => {
    setLoad({ state: "loading" });
    setNotice(null);
    setPanel(null);
    refresh();
  }, [refresh]);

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
                  {inviterOf(i).slice(0, 1).toUpperCase()}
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
                  ...(family.isOwner ? [{ label: "Mời thêm người thân", onSelect: () => setPanel("invite") }] : []),
                  { label: "Rời gia đình", tone: "no" as const, onSelect: () => setPanel("leave") },
                ]}
                note={family.isOwner ? undefined : "Chỉ chủ gia đình mới mời thêm người."}
              />
            )}
          </div>
          <p className="vf-muted">
            {family
              ? "Khi một người gặp đối tượng lừa đảo nguy hiểm, tất cả thành viên còn lại đều nhận được cảnh báo. Xem cảnh báo và bật thông báo trên máy tính ở biểu tượng chuông góc trên."
              : "Bạn chưa có gia đình. Mời người thân bằng số điện thoại để tạo gia đình; khi một người gặp đối tượng nguy hiểm, cả nhà đều được báo."}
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
          {(!family || panel === "invite") && (
            <InviteForm
              myPhone={me}
              family={family}
              onCancel={family ? closePanel : undefined}
              onInvite={async (phone) => {
                const ok = await act(
                  () => smartGuardApi.family.invite(me, phone),
                  `Đã gửi lời mời tới ${formatPhone(phone)}. Người thân mở tab Gia đình trên web hoặc app để đồng ý.`,
                  "Gửi lời mời không thành công.",
                );
                if (ok && family) setPanel(null);
                return ok;
              }}
            />
          )}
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

    </div>
  );
}
