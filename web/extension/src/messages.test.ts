import { describe, expect, it } from "vitest";
import { isMessage } from "./messages";

describe("isMessage", () => {
  it("accepts the two messages the pages send", () => {
    expect(isMessage({ type: "inspect", url: "https://a.vn" })).toBe(true);
    expect(isMessage({ type: "allow", host: "a.vn" })).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isMessage(null)).toBe(false);
    expect(isMessage("allow")).toBe(false);
    expect(isMessage({ type: "allow", host: "" })).toBe(false);
    expect(isMessage({ type: "allow", host: 3 })).toBe(false);
    expect(isMessage({ type: "inspect" })).toBe(false);
    expect(isMessage({ type: "clear", host: "a.vn" })).toBe(false);
  });
});
