import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

type Handler = (event: { data: { json: () => unknown }; waitUntil: (p: Promise<unknown>) => void }) => void;

async function push(payload: unknown) {
  const handlers: Record<string, Handler> = {};
  const showNotification = vi.fn(async (title: string, options: NotificationOptions) => ({ title, options }));
  const worker = {
    addEventListener: (type: string, fn: Handler) => { handlers[type] = fn; },
    clients: { matchAll: async () => [] },
    registration: { showNotification },
  };
  new Function("self", readFileSync(join(process.cwd(), "public/sw.js"), "utf8"))(worker);
  const waiting: Promise<unknown>[] = [];
  handlers.push({ data: { json: () => payload }, waitUntil: (p) => waiting.push(p) });
  await Promise.all(waiting);
  return showNotification.mock.calls[0];
}

describe("thông báo đẩy", () => {
  it("dùng logo của trang, và file icon đó có thật", async () => {
    const [title, options] = await push({ title: "Người thân gặp nguy", type: "SOS" });
    expect(title).toBe("Người thân gặp nguy");
    for (const url of [options.icon!, (options as { badge?: string }).badge!]) {
      expect(url).toMatch(/^\//);
      expect([join("public", url), join("src/app", url)].some((file) => existsSync(join(process.cwd(), file)))).toBe(true);
    }
  });
});
