import { describe, expect, it } from "vitest";
import { VIETNAM_BOUNDS } from "./area";
import { PROVINCES, describePlace, nearestPlace } from "./places";

describe("PROVINCES", () => {
  it("đủ 63 tỉnh, thành phố, mỗi nơi có ít nhất một điểm nằm trong Việt Nam", () => {
    const [[south, west], [north, east]] = VIETNAM_BOUNDS;
    expect(new Set(PROVINCES.map((p) => p.name)).size).toBe(63);
    for (const p of PROVINCES) {
      expect(p.places.length, p.name).toBeGreaterThan(0);
      expect(new Set(p.places.map(([name]) => name)).size, p.name).toBe(p.places.length);
      for (const [name, lat, lng] of p.places) {
        expect(lat > south && lat < north && lng > west && lng < east, name).toBe(true);
      }
    }
  });
});

describe("describePlace", () => {
  it.each([
    [{ lat: 21.0285, lng: 105.8542 }, "Gần Quận Hoàn Kiếm, Hà Nội"],
    [{ lat: 10.7546, lng: 106.6677 }, "Gần Quận 5, TP. Hồ Chí Minh"],
    [{ lat: 16.0605, lng: 108.2196 }, "Gần Quận Hải Châu, Đà Nẵng"],
  ])("%j → %s", (at, out) => {
    expect(describePlace(at)).toBe(out);
  });

  it("xa mọi nơi có tên thì ghi tọa độ", () => {
    expect(nearestPlace({ lat: 12, lng: 110 })).toBeNull();
    expect(describePlace({ lat: 12, lng: 110 })).toBe("Vĩ độ 12.000, kinh độ 110.000");
  });
});
