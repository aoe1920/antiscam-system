import { describe, expect, it } from "vitest";
import { isTrusted, pageHost } from "./host";

describe("pageHost", () => {
  it("returns only the hostname, never the path or query", () => {
    expect(pageHost("https://shop.example.vn/cart?id=42&token=abc#pay")).toBe("shop.example.vn");
  });

  it("drops a leading www and a trailing dot and lowercases", () => {
    expect(pageHost("http://WWW.Example.COM./a")).toBe("example.com");
  });

  it("keeps www inside the name", () => {
    expect(pageHost("https://mywww.example.com")).toBe("mywww.example.com");
  });

  it("returns the punycode form for unicode domains so look-alikes reach the server", () => {
    expect(pageHost("https://vietcombạnk.com")).toBe("xn--vietcombnk-lj3e.com");
  });

  it("ignores pages that are not http or https", () => {
    expect(pageHost("chrome://extensions")).toBeNull();
    expect(pageHost("chrome-extension://abc/warning.html")).toBeNull();
    expect(pageHost("file:///Users/me/a.html")).toBeNull();
    expect(pageHost("about:blank")).toBeNull();
    expect(pageHost("javascript:alert(1)")).toBeNull();
  });

  it("ignores local machines", () => {
    expect(pageHost("http://localhost:3000")).toBeNull();
    expect(pageHost("http://127.0.0.1:8000/docs")).toBeNull();
    expect(pageHost("http://[::1]/")).toBeNull();
    expect(pageHost("http://printer.local")).toBeNull();
  });

  it("still checks public IP addresses", () => {
    expect(pageHost("http://45.12.3.9/login")).toBe("45.12.3.9");
  });

  it("returns null for garbage", () => {
    expect(pageHost("")).toBeNull();
    expect(pageHost("not a url")).toBeNull();
  });
});

describe("isTrusted", () => {
  const list = ["google.com", "gov.vn"];

  it("matches the domain and its subdomains", () => {
    expect(isTrusted("google.com", list)).toBe(true);
    expect(isTrusted("mail.google.com", list)).toBe(true);
    expect(isTrusted("dichvucong.gov.vn", list)).toBe(true);
  });

  it("does not trust names that only end with the same letters", () => {
    expect(isTrusted("evilgoogle.com", list)).toBe(false);
    expect(isTrusted("fakegov.vn", list)).toBe(false);
  });

  it("does not trust a trusted name used as a prefix", () => {
    expect(isTrusted("google.com.login-verify.xyz", list)).toBe(false);
  });

  it("uses the built-in list by default", () => {
    expect(isTrusted("www.youtube.com")).toBe(true);
    expect(isTrusted("vietcombank-support.top")).toBe(false);
  });
});
