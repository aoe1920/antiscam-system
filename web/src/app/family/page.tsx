"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import MemberList from "@/components/family/MemberList";
import InviteForm from "@/components/family/InviteForm";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { toFamilyLinks, memberTitle, type FamilyLinks, type FamilyMember } from "@/lib/family";
import { formatPhone } from "@/lib/phone";
import { normalizePhone } from "@/lib/verifyInput";
import { useSession } from "@/lib/useSession";

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; links: FamilyLinks };

const LIST_FAILED = "Chưa tải được danh sách liên kết gia đình.";

export default function FamilyPage() {
  const session = useSession();
  const me = session ? normalizePhone(session.user.phone) : null;
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    if (!me) return;
    try {
      setLoad({ state: "ready", links: toFamilyLinks(await smartGuardApi.family.list(me)) });
    } catch (err) {
      setLoad({ state: "error", message: apiErrorMessage(err, LIST_FAILED) });
    }
  }, [me]);

  useEffect(() => {
    setLoad({ state: "loading" });
    refresh();
  }, [refresh]);

  const act = async (job: () => Promise<unknown>, done: string, failed: string): Promise<boolean> => {
    setNotice(null);
    try {
      await job();
      setNotice({ text: done });
      await refresh();
      return true;
    } catch (err) {
      setNotice({ text: apiErrorMessage(err, failed), error: true });
      return false;
    }
  };

  if (!session || !me) {
    return (
      <div className="vf-stage">
        <h1 className="sr-only">Gia đình</h1>
        <section className="rp-card frost fm-gate">
          <h2 className="rp-head">Kết nối gia đình</h2>
          <p className="vf-muted">
            Đăng nhập để mời người thân làm người bảo hộ. Khi bạn gặp số hoặc tài khoản lừa đảo nguy hiểm, người bảo hộ nhận được cảnh báo SOS ngay.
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

  const links = load.state === "ready" ? load.links : null;
  const unlink = (userPhone: string, guardianPhone: string, who: string) =>
    act(() => smartGuardApi.family.unlink(userPhone, guardianPhone), `Đã huỷ liên kết với ${who}.`, "Huỷ liên kết không thành công.");

  return (
    <div className="vf-stage">
      <h1 className="sr-only">Gia đình</h1>
      <p className="fm-sync">
        App SmartGuard trên điện thoại dùng số <b>{formatPhone(me)}</b> sẽ thấy cùng danh sách này và cùng lịch sử kiểm tra.
      </p>
      {notice && (
        <p className={notice.error ? "vf-err fm-notice" : "fm-notice"} role={notice.error ? "alert" : "status"}>
          {notice.text}
        </p>
      )}

      {load.state === "loading" && <p className="vf-muted">Đang tải danh sách gia đình…</p>}
      {load.state === "error" && (
        <section className="rp-card rp-card-compact frost" role="alert">
          <p className="vf-err">{load.message}</p>
          <button type="button" className="rp-back" onClick={refresh}>
            Thử lại
          </button>
        </section>
      )}

      {links && links.wards.some((m) => !m.confirmed) && (
        <section className="rp-card frost fm-invites" aria-labelledby="fm-requests">
          <div>
            <h2 id="fm-requests" className="rp-head">
              Lời mời bảo hộ
            </h2>
            <p className="vf-muted">Đồng ý để nhận cảnh báo SOS khi người thân gặp đối tượng lừa đảo nguy hiểm.</p>
          </div>
          <MemberList
            label="Lời mời bảo hộ đang chờ"
            members={links.wards.filter((m) => !m.confirmed)}
            empty=""
            pendingText="Đang chờ bạn đồng ý"
            actionsFor={(m: FamilyMember) => [
              {
                label: "Đồng ý",
                primary: true,
                run: async () =>
                  void (await act(
                    () => smartGuardApi.family.confirm(m.phone, me),
                    `Bạn đã trở thành người bảo hộ của ${memberTitle(m)}.`,
                    "Xác nhận không thành công.",
                  )),
              },
              {
                label: "Từ chối",
                confirm: `Từ chối lời mời của ${memberTitle(m)}?`,
                run: async () => void (await unlink(m.phone, me, memberTitle(m))),
              },
            ]}
          />
        </section>
      )}

      {links && (
        <>
          <section className="rp-card frost" aria-labelledby="fm-guardians">
            <div>
              <h2 id="fm-guardians" className="rp-head">
                Người bảo hộ của tôi
              </h2>
              <p className="vf-muted">Những người này nhận cảnh báo SOS khi bạn gặp đối tượng lừa đảo nguy hiểm.</p>
            </div>
            <MemberList
              label="Người bảo hộ của tôi"
              members={links.guardians}
              empty="Bạn chưa có người bảo hộ nào."
              pendingText="Chờ người thân đồng ý"
              actionsFor={(m: FamilyMember) => [
                {
                  label: m.confirmed ? "Huỷ liên kết" : "Rút lời mời",
                  confirm: `Huỷ liên kết với ${memberTitle(m)}?`,
                  run: async () => void (await unlink(me, m.phone, memberTitle(m))),
                },
              ]}
            />
            <InviteForm
              myPhone={me}
              links={links}
              onInvite={(phone, rel) =>
                act(
                  () => smartGuardApi.family.invite(me, phone, rel),
                  `Đã gửi lời mời tới ${formatPhone(phone)}. Người thân mở tab Gia đình trên web hoặc app để đồng ý.`,
                  "Gửi lời mời không thành công.",
                )
              }
            />
          </section>

          <section className="rp-card frost" aria-labelledby="fm-wards">
            <div>
              <h2 id="fm-wards" className="rp-head">
                Tôi đang bảo hộ
              </h2>
              <p className="vf-muted">Bạn sẽ nhận cảnh báo SOS khi những người này gặp nguy hiểm.</p>
            </div>
            <MemberList
              label="Người tôi đang bảo hộ"
              members={links.wards.filter((m) => m.confirmed)}
              empty="Bạn chưa bảo hộ ai."
              pendingText=""
              actionsFor={(m: FamilyMember) => [
                {
                  label: "Huỷ liên kết",
                  confirm: `Thôi bảo hộ ${memberTitle(m)}?`,
                  run: async () => void (await unlink(m.phone, me, memberTitle(m))),
                },
              ]}
            />
          </section>
        </>
      )}
    </div>
  );
}
