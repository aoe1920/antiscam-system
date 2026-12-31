import { describe, expect, it } from "vitest";
import { DEFAULT_ACCOUNT_REGEX, draftOf, filterBanks, safeLogoUrl, testAccount, toBankPayload, toBanks, validateBank, type BankDraft } from "./banks";

const RAW = [
  { bin: "970436", code: "VCB", short_name: "Vietcombank", name: "Ngân hàng TMCP Ngoại Thương Việt Nam", account_no_regex: "^[0-9]{10,13}$", logo_url: "https://logo.test/vcb.png", is_napas_supported: true, is_active: true },
  { bin: "970415", code: "ICB", short_name: "VietinBank", name: "Ngân hàng TMCP Công Thương Việt Nam", account_no_regex: "^[0-9]{8,16}$", logo_url: "http://logo.test/bad.png", is_active: false },
  { bin: " 970422 ", code: "MB", short_name: "MBBank", name: "Ngân hàng TMCP Quân Đội" },
  { bin: "", code: "X" },
  { code: "Y" },
  null,
];

describe("toBanks", () => {
  it("bỏ dòng thiếu BIN, cắt khoảng trắng, sắp theo tên ngắn", () => {
    expect(toBanks(RAW).map((b) => b.bin)).toEqual(["970422", "970436", "970415"]);
  });

  it("cờ và biểu thức thiếu thì lấy mặc định của backend, false giữ nguyên", () => {
    const [mb, vcb, vietin] = toBanks(RAW);
    expect(mb).toMatchObject({ is_active: true, is_napas_supported: true, account_no_regex: DEFAULT_ACCOUNT_REGEX, logo_url: null });
    expect(vcb.logo_url).toBe("https://logo.test/vcb.png");
    expect(vietin.is_active).toBe(false);
    expect(vietin.logo_url).toBeNull();
  });

  it("không phải mảng thì rỗng", () => {
    expect(toBanks({})).toEqual([]);
  });
});

describe("filterBanks", () => {
  const rows = toBanks(RAW);
  it.each([
    ["cong thuong", ["970415"]],
    ["CÔNG THƯƠNG", ["970415"]],
    ["quan doi", ["970422"]],
    ["vcb", ["970436"]],
    ["9704", ["970422", "970436", "970415"]],
    ["  ", ["970422", "970436", "970415"]],
    ["khong co", []],
  ])("%j", (q, bins) => {
    expect(filterBanks(rows, q).map((b) => b.bin)).toEqual(bins);
  });
});

describe("safeLogoUrl", () => {
  it("chỉ giữ đường dẫn https an toàn", () => {
    expect(safeLogoUrl(" https://logo.test/vcb.png ")).toBe("https://logo.test/vcb.png");
    expect(safeLogoUrl("http://logo.test/vcb.png")).toBeNull();
    expect(safeLogoUrl("javascript:alert(1)")).toBeNull();
    expect(safeLogoUrl("https://logo.test/a b.png")).toBeNull();
    expect(safeLogoUrl("https://user:pass@logo.test/a.png")).toBeNull();
    expect(safeLogoUrl("https://localhost/a.png")).toBeNull();
    expect(safeLogoUrl(`https://logo.test/${"a".repeat(500)}.png`)).toBeNull();
  });
});

describe("validateBank", () => {
  const ok: BankDraft = { bin: "970403", code: "STB", shortName: "Sacombank", name: "Ngân hàng TMCP Sài Gòn Thương Tín", logoUrl: "https://logo.test/stb.png", regex: "^[0-9]{12}$", napas: true, active: true };

  it("biểu mẫu hợp lệ", () => {
    expect(validateBank(ok, new Set(["970436"]))).toEqual({});
    expect(validateBank({ ...ok, logoUrl: "" }, null)).toEqual({});
  });

  it.each([
    ["bin", { bin: "97040" }],
    ["bin", { bin: "9704031" }],
    ["bin", { bin: "97040a" }],
    ["code", { code: "S" }],
    ["code", { code: "S-TB" }],
    ["shortName", { shortName: " S " }],
    ["name", { name: "Ab" }],
    ["logoUrl", { logoUrl: "http://logo.test/stb.png" }],
    ["logoUrl", { logoUrl: "javascript:alert(1)" }],
    ["regex", { regex: "[0-9]{12}" }],
    ["regex", { regex: "^[0-9{12}$" }],
    ["regex", { regex: "^[0-9]{12}" }],
  ])("báo lỗi ở %s", (field, patch) => {
    expect(Object.keys(validateBank({ ...ok, ...patch }, null))).toEqual([field]);
  });

  it("thêm mới trùng BIN thì báo, sửa (không truyền danh sách) thì không", () => {
    expect(validateBank({ ...ok, bin: "970436" }, new Set(["970436"])).bin).toMatch(/đã có/);
    expect(validateBank({ ...ok, bin: "970436" }, null)).toEqual({});
  });
});

describe("toBankPayload và draftOf", () => {
  it("cắt khoảng trắng, viết hoa mã, giữ cờ và logo", () => {
    expect(
      toBankPayload({ bin: " 970403 ", code: " stb ", shortName: " Sacombank ", name: " NH Sài Gòn ", logoUrl: " https://logo.test/s.png ", regex: " ^\\d+$ ", napas: false, active: true }),
    ).toEqual({
      bin: "970403",
      code: "STB",
      short_name: "Sacombank",
      name: "NH Sài Gòn",
      account_no_regex: "^\\d+$",
      logo_url: "https://logo.test/s.png",
      is_napas_supported: false,
      is_active: true,
    });
  });

  it("đi một vòng dữ liệu không đổi", () => {
    const b = toBanks(RAW)[1];
    expect(toBankPayload(draftOf(b))).toEqual(b);
  });

  it("biểu mẫu mới dùng biểu thức mặc định, logo rỗng và bật cả hai cờ", () => {
    expect(draftOf()).toMatchObject({ bin: "", logoUrl: "", regex: DEFAULT_ACCOUNT_REGEX, napas: true, active: true });
  });
});

describe("testAccount", () => {
  it("bỏ khoảng trắng trong số mẫu rồi thử", () => {
    expect(testAccount("^[0-9]{10,13}$", "0071 0001 2345")).toBe(true);
    expect(testAccount("^[0-9]{10,13}$", "12345")).toBe(false);
  });
  it("biểu thức hỏng thì null", () => {
    expect(testAccount("^[0-9$", "1")).toBeNull();
  });
});
