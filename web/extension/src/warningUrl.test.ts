import { describe, expect, it } from "vitest";
import { toVerdict } from "./verdict";
import { buildWarningUrl, readWarning } from "./warningUrl";

describe("warning url", () => {
  it("round-trips the page and threat details", () => {
    const v = toVerdict("evil.top", { is_malicious: true, threat_type: "FAKE_BANK", target_brand: "VIETCOMBANK" }, 0);
    const url = buildWarningUrl("chrome-extension://id/warning.html", "https://evil.top/a?b=1&c=2#d", v);
    expect(url.indexOf("chrome-extension://id/warning.html?")).toBe(0);
    expect(readWarning(url.slice(url.indexOf("?")))).toEqual({
      from: "https://evil.top/a?b=1&c=2#d",
      host: "evil.top",
      threat: "FAKE_BANK",
      brand: "VIETCOMBANK",
    });
  });

  it("leaves out empty threat details", () => {
    const url = buildWarningUrl("w.html", "https://evil.top/", toVerdict("evil.top", { is_malicious: true }, 0));
    expect(url).toBe("w.html?from=https%3A%2F%2Fevil.top%2F&host=evil.top");
    expect(readWarning(url.slice(url.indexOf("?")))).toMatchObject({ threat: null, brand: null });
  });

  it("rejects links that would send the user somewhere else", () => {
    expect(readWarning("?from=javascript%3Aalert(1)&host=evil.top")).toBeNull();
    expect(readWarning("?from=https%3A%2F%2Fbank.vn%2F&host=evil.top")).toBeNull();
    expect(readWarning("?host=evil.top")).toBeNull();
    expect(readWarning("?from=https%3A%2F%2Fevil.top%2F")).toBeNull();
  });

  it("matches the host the same way the checker does", () => {
    expect(readWarning("?from=https%3A%2F%2Fwww.evil.top%2Fx&host=evil.top")).toMatchObject({ host: "evil.top" });
  });
});
