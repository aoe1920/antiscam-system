// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packExtension } from "../../extension/pack.mjs";

const files: Record<string, string> = {};
let folder: string;
let first: Buffer;

function unzip(zip: Buffer) {
  const count = zip.readUInt16LE(zip.length - 12);
  let at = zip.readUInt32LE(zip.length - 6);
  for (let i = 0; i < count; i++) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const start = zip.readUInt32LE(at + 42) + 30 + nameLength;
    files[name] = inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(at + 20))).toString("utf8");
    at += 46 + nameLength;
  }
}

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "smartguard-ext-"));
  packExtension(join(folder, "a.zip"));
  first = readFileSync(join(folder, "a.zip"));
  unzip(first);
}, 60_000);

afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("gói tiện ích trình duyệt", () => {
  it("có manifest ở ngay thư mục gốc và đủ mọi tệp mà manifest và các trang cần", () => {
    const manifest = JSON.parse(files["manifest.json"]);
    const needed = [
      manifest.background.service_worker,
      manifest.action.default_popup,
      "warning.html",
      ...Object.values(manifest.icons as Record<string, string>),
      ...Object.values(manifest.action.default_icon as Record<string, string>),
    ];
    for (const [name, text] of Object.entries(files)) {
      if (name.endsWith(".html")) needed.push(...Array.from(text.matchAll(/(?:src|href)="([^"]+)"/g), (m) => m[1]));
      if (name.endsWith(".js")) needed.push(...Array.from(text.matchAll(/from "\.\/([^"]+)"/g), (m) => `dist/${m[1]}`));
    }
    expect(needed.filter((name) => !(name in files))).toEqual([]);
  });

  it("chỉ có tệp để chạy, không có mã nguồn hay test", () => {
    const allowed = /^(manifest\.json|popup\.html|warning\.html|ext\.css|icons\/icon\d+\.png|dist\/[A-Za-z]+\.js)$/;
    expect(Object.keys(files).filter((name) => !allowed.test(name))).toEqual([]);
    expect(Object.keys(files).filter((name) => /test/i.test(name))).toEqual([]);
  });

  it("không có khóa hay đường dẫn của máy đóng gói", () => {
    const text = Object.entries(files)
      .filter(([name]) => !name.endsWith(".png"))
      .map(([, content]) => content)
      .join("\n");
    expect(text).not.toMatch(/[A-Za-z]:[\\/](Users|coder)|\/(home|Users)\/|sourceMappingURL|AIza|BEGIN [A-Z ]*KEY|localhost:\d/);
    expect(text).not.toContain(process.cwd());
  });

  it("đóng gói lại cho ra đúng tệp cũ", () => {
    packExtension(join(folder, "b.zip"));
    expect(readFileSync(join(folder, "b.zip")).equals(first)).toBe(true);
  }, 60_000);
});
