import { describe, expect, it } from "vitest";
import { alertsAround, formatDistance, locate, metersBetween, tidyAlertTitle, toAreaAlerts } from "./area";

describe("alertsAround", () => {
  it("chỉ giữ cảnh báo trong 3 km, gần lên trước, bỏ mục không có tọa độ", () => {
    const all = toAreaAlerts([
      { id: "xa", title: "t", lat: 10.8, lng: 106.68 },
      { id: "gan", title: "t", lat: 10.77, lng: 106.68 },
      { id: "sat", title: "t", lat: 10.761, lng: 106.68 },
      { id: "trong", title: "t" },
    ]);
    const near = alertsAround(all, { lat: 10.76, lng: 106.68 });
    expect(near.map((a) => [a.id, Math.round(a.distance_meters)])).toEqual([
      ["sat", 111],
      ["gan", 1112],
    ]);
  });

  it("đo đúng khoảng cách Hà Nội và TP. Hồ Chí Minh", () => {
    expect(metersBetween({ lat: 21.0285, lng: 105.8542 }, { lat: 10.7769, lng: 106.7009 }) / 1000).toBeCloseTo(1143, -1);
  });
});

describe("toAreaAlerts", () => {
  it("giữ mục hợp lệ, bỏ mục thiếu id hoặc tiêu đề", () => {
    const out = toAreaAlerts([
      { id: "a", title: "Cọc phòng", lat: 10.76, lng: 106.68, distance_meters: 420, risk_level: "CRITICAL" },
      { id: 5, title: "sai id" },
      { id: "b" },
      null,
      "x",
    ]);
    expect(out).toEqual([{ id: "a", title: "Cọc phòng", lat: 10.76, lng: 106.68, distance_meters: 420, level: "CRITICAL" }]);
  });

  it("tọa độ sai hoặc thiếu một nửa thì bỏ cả cặp, mục vẫn ở lại danh sách", () => {
    const out = toAreaAlerts([
      { id: "a", title: "t", lat: 91, lng: 106 },
      { id: "b", title: "t", lat: 10, lng: "106" },
      { id: "c", title: "t", lat: 10, lng: Number.NaN },
      { id: "d", title: "t", lat: -33.9, lng: -181 },
      { id: "e", title: "t", lat: 0, lng: 0 },
    ]);
    expect(out.map((a) => [a.id, a.lat, a.lng])).toEqual([
      ["a", null, null],
      ["b", null, null],
      ["c", null, null],
      ["d", null, null],
      ["e", 0, 0],
    ]);
  });

  it("khoảng cách không phải số thành NaN, mức rủi ro lạ thành null", () => {
    const [a] = toAreaAlerts([{ id: "a", title: "t", distance_meters: "420", risk_level: 3 }]);
    expect(a.distance_meters).toBeNaN();
    expect(a.level).toBeNull();
  });

  it("dữ liệu không phải mảng thì trả mảng rỗng", () => {
    expect(toAreaAlerts({ data: [] })).toEqual([]);
    expect(toAreaAlerts(undefined)).toEqual([]);
  });
});

describe("formatDistance", () => {
  it.each([
    [0, "0 m"],
    [419.6, "420 m"],
    [999.4, "999 m"],
    [1000, "1 km"],
    [2350, "2,4 km"],
    [Number.NaN, ""],
    [Number.POSITIVE_INFINITY, ""],
  ])("%s → %j", (m, out) => {
    expect(formatDistance(m)).toBe(out);
  });
});

const fakeGeo = (result: { lat: number; lng: number } | { code: number }): Geolocation =>
  ({
    getCurrentPosition: (ok: PositionCallback, fail?: PositionErrorCallback | null) => {
      if ("code" in result) fail?.({ code: result.code } as GeolocationPositionError);
      else ok({ coords: { latitude: result.lat, longitude: result.lng } } as GeolocationPosition);
    },
  }) as unknown as Geolocation;

describe("locate", () => {
  it("trả về tọa độ hiện tại", async () => {
    await expect(locate(fakeGeo({ lat: 10.8, lng: 106.7 }))).resolves.toEqual({ lat: 10.8, lng: 106.7 });
  });

  it("phân biệt bị từ chối quyền với lỗi khác", async () => {
    await expect(locate(fakeGeo({ code: 1 }))).rejects.toBe("denied");
    await expect(locate(fakeGeo({ code: 2 }))).rejects.toBe("unavailable");
    await expect(locate(fakeGeo({ code: 3 }))).rejects.toBe("unavailable");
  });

  it("trình duyệt không có geolocation", async () => {
    await expect(locate(undefined)).rejects.toBe("unsupported");
  });
});

describe("tidyAlertTitle", () => {
  it.each([
    ["Cảnh báo lừa đảo (DEPOSIT_SCAM): Lừa cọc phòng trọ hẻm 227", "Lừa cọc: Lừa cọc phòng trọ hẻm 227"],
    ["Cảnh báo lừa đảo (TASK_SCAM):   Tuyển CTV ", "Việc nhẹ lương cao: Tuyển CTV"],
    ["Cảnh báo lừa đảo (IMPERSONATION): Giả danh công an", "Giả danh công an"],
    ["Cảnh báo lừa đảo (PHISHING): ", "Đường dẫn giả"],
    ["Cảnh báo lừa đảo (XYZ):", "Cảnh báo lừa đảo"],
    ["Lừa cọc phòng Q.5", "Lừa cọc phòng Q.5"],
    ["  Có (DEPOSIT_SCAM) ở giữa ", "Có (DEPOSIT_SCAM) ở giữa"],
  ])("%j → %j", (input, out) => {
    expect(tidyAlertTitle(input)).toBe(out);
  });

  it("toAreaAlerts dùng tiêu đề đã làm gọn", () => {
    expect(toAreaAlerts([{ id: "a", title: "Cảnh báo lừa đảo (TASK_SCAM): Nạp tiền" }])[0].title).toBe("Việc nhẹ lương cao: Nạp tiền");
  });
});
