import { describe, expect, it } from "vitest";
import { apiErrorMessage } from "./apiError";

describe("apiErrorMessage", () => {
  it("ưu tiên câu backend trả trong detail.message", () => {
    const err = { response: { status: 400, data: { detail: { code: "INVALID_QR_PAYLOAD", message: "Chuỗi mã QR không đúng định dạng" } } } };
    expect(apiErrorMessage(err)).toBe("Chuỗi mã QR không đúng định dạng");
  });

  it("detail dạng chuỗi cũng dùng được", () => {
    expect(apiErrorMessage({ response: { status: 404, data: { detail: "Không tìm thấy" } } })).toBe("Không tìm thấy");
  });

  it("422 của FastAPI trả mảng detail thì không in mảng ra", () => {
    const err = { response: { status: 422, data: { detail: [{ loc: ["body", "value"], msg: "field required" }] } } };
    expect(apiErrorMessage(err)).toBe("Dữ liệu gửi đi chưa đúng định dạng.");
  });

  it("phân biệt hết giờ, mất mạng và lỗi máy chủ", () => {
    expect(apiErrorMessage({ code: "ECONNABORTED", message: "timeout of 10000ms exceeded" })).toMatch(/quá lâu/);
    expect(apiErrorMessage({ code: "ERR_NETWORK", message: "Network Error" })).toMatch(/Không kết nối được/);
    expect(apiErrorMessage({ response: { status: 503, data: {} } })).toMatch(/sự cố/);
    expect(apiErrorMessage({ response: { status: 429, data: {} } })).toMatch(/quá nhanh/);
  });

  it("giá trị lạ thì dùng câu mặc định", () => {
    expect(apiErrorMessage(null)).toMatch(/không thành công/);
    expect(apiErrorMessage("boom", "X")).toBe("X");
    expect(apiErrorMessage({ response: { status: 400, data: { detail: { message: "  " } } } }, "X")).toBe("X");
  });
});
