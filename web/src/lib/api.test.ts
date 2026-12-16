import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient, smartGuardApi } from "./api";

describe("smartGuardApi.fetchHistory", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("không gửi limit vượt giới hạn 1–100 của backend", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: [] } });
    await smartGuardApi.fetchHistory(200);
    await smartGuardApi.fetchHistory(0);
    await smartGuardApi.fetchHistory(Number.NaN);
    expect(get.mock.calls.map((c) => (c[1] as { params: { limit: number } }).params.limit)).toEqual([100, 1, 10]);
  });
});

describe("smartGuardApi.decodeQrImage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("trả chuỗi gốc của mã QR", async () => {
    vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: { is_valid: true, raw_payload: "000201abc" } } });
    expect(await smartGuardApi.decodeQrImage(new File(["x"], "qr.png"))).toBe("000201abc");
  });
});
