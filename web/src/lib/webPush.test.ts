import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ push: { publicKey: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn(), test: vi.fn() } }));
vi.mock("./api", () => ({ smartGuardApi: { push: h.push } }));

import { installPush, uninstallPush } from "@/test/pushStub";
import { PUSH_OWNER_KEY, PushSetupError, SW_URL, disablePush, enablePush, keyToBytes, pushState, pushSupported } from "./webPush";

const ME = "0912345678";

describe("thông báo trên trình duyệt", () => {
  beforeEach(() => {
    h.push.publicKey.mockResolvedValue({ enabled: true, public_key: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U" });
    h.push.subscribe.mockResolvedValue({});
    h.push.unsubscribe.mockResolvedValue({});
  });
  afterEach(() => {
    uninstallPush();
    localStorage.removeItem(PUSH_OWNER_KEY);
    Object.values(h.push).forEach((f) => f.mockReset());
  });

  it("đổi khoá base64url sang byte", () => {
    expect(Array.from(keyToBytes("AQID"))).toEqual([1, 2, 3]);
    expect(Array.from(keyToBytes("-_8"))).toEqual([251, 255]);
    expect(Array.from(keyToBytes("AQ"))).toEqual([1]);
    expect(keyToBytes("BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U")).toHaveLength(65);
  });

  it("trình duyệt thiếu service worker, PushManager hoặc Notification thì coi là không hỗ trợ", async () => {
    expect(pushSupported()).toBe(false);
    expect(await pushState(ME)).toBe("unsupported");
    installPush();
    expect(pushSupported()).toBe(true);
    vi.stubGlobal("Notification", undefined);
    delete (window as { Notification?: unknown }).Notification;
    expect(pushSupported()).toBe(false);
    installPush();
    delete (window as { PushManager?: unknown }).PushManager;
    expect(pushSupported()).toBe(false);
    await expect(enablePush(ME)).rejects.toMatchObject({ reason: "failed" });
    await expect(disablePush(ME)).resolves.toBeUndefined();
  });

  it("bật: xin quyền, đăng ký service worker, gửi đăng ký lên máy chủ theo số của mình", async () => {
    const { sw, pushManager, N } = installPush();
    expect(await pushState(ME)).toBe("off");
    await enablePush(ME);
    expect(N.requestPermission).toHaveBeenCalled();
    expect(sw.register).toHaveBeenCalledWith(SW_URL);
    const opts = (pushManager.subscribe.mock.calls as unknown as [{ userVisibleOnly: boolean; applicationServerKey: Uint8Array }][])[0][0];
    expect(opts.userVisibleOnly).toBe(true);
    expect(opts.applicationServerKey).toHaveLength(65);
    expect(h.push.subscribe).toHaveBeenCalledWith(ME, { endpoint: "https://push.example/sub-1", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }, expect.any(String));
    expect(localStorage.getItem(PUSH_OWNER_KEY)).toBe(ME);
    expect(await pushState(ME)).toBe("on");
    expect(await pushState("0987654321")).toBe("off");
  });

  it("đã có đăng ký sẵn thì dùng lại, không đăng ký mới", async () => {
    const { pushManager } = installPush({ permission: "granted", existing: true });
    await enablePush(ME);
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(h.push.subscribe).toHaveBeenCalledTimes(1);
  });

  it("máy chủ chưa bật Web Push thì báo, không xin quyền", async () => {
    const { N } = installPush();
    h.push.publicKey.mockResolvedValue({ enabled: false, public_key: null });
    const err = await enablePush(ME).catch((e) => e);
    expect(err).toBeInstanceOf(PushSetupError);
    expect(err.reason).toBe("server-off");
    expect(N.requestPermission).not.toHaveBeenCalled();
    h.push.publicKey.mockResolvedValue({ enabled: true, public_key: null });
    await expect(enablePush(ME)).rejects.toMatchObject({ reason: "server-off" });
  });

  it("người dùng không cho phép thì báo và không đăng ký", async () => {
    const { sw } = installPush({ ask: "denied" });
    await expect(enablePush(ME)).rejects.toMatchObject({ reason: "denied" });
    expect(sw.register).not.toHaveBeenCalled();
    expect(await pushState(ME)).toBe("denied");
    installPush({ ask: "default" });
    await expect(enablePush(ME)).rejects.toMatchObject({ reason: "denied" });
  });

  it("có đăng ký nhưng quyền chưa cấp thì coi là tắt", async () => {
    installPush({ permission: "default", existing: true });
    localStorage.setItem(PUSH_OWNER_KEY, ME);
    expect(await pushState(ME)).toBe("off");
  });

  it("tắt: báo máy chủ, huỷ đăng ký trên trình duyệt, quên chủ sở hữu", async () => {
    const { sub } = installPush({ permission: "granted", existing: true });
    localStorage.setItem(PUSH_OWNER_KEY, ME);
    await disablePush(ME);
    expect(h.push.unsubscribe).toHaveBeenCalledWith(ME, "https://push.example/sub-1");
    expect(sub.unsubscribe).toHaveBeenCalled();
    expect(localStorage.getItem(PUSH_OWNER_KEY)).toBeNull();
  });

  it("tắt khi máy chủ lỗi vẫn huỷ trên trình duyệt; chưa đăng ký thì không gọi máy chủ", async () => {
    const { sub } = installPush({ permission: "granted", existing: true });
    h.push.unsubscribe.mockRejectedValue(new Error("offline"));
    await disablePush(ME);
    expect(sub.unsubscribe).toHaveBeenCalled();
    installPush({ permission: "granted" });
    h.push.unsubscribe.mockClear();
    await disablePush(ME);
    expect(h.push.unsubscribe).not.toHaveBeenCalled();
  });
});
