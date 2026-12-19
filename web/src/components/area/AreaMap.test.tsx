import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";

/** Leaflet giả: ghi lại các lớp được vẽ để kiểm tra mà không cần canvas hay mạng */
const h = vi.hoisted(() => {
  type Shape = { kind: string; at: [number, number]; opts: Record<string, unknown>; tip?: string };
  const state = { shapes: [] as Shape[], fits: [] as unknown[], removed: 0, maps: 0, cleared: 0, opts: [] as unknown[] };
  const shape = (kind: string) => (at: [number, number], opts: Record<string, unknown>) => {
    const s: Shape = { kind, at, opts };
    const api = {
      addTo: () => {
        state.shapes.push(s);
        return api;
      },
      bindTooltip: (t: string) => {
        s.tip = t;
        return api;
      },
      // Leaflet thật ném lỗi ở đây khi bản đồ chưa có góc nhìn (lớp chưa được gắn vào bản đồ)
      getBounds: () => {
        throw new TypeError("Cannot read properties of undefined (reading 'layerPointToLatLng')");
      },
    };
    return api;
  };
  const L = {
    map: (_el: unknown, opts: unknown) => {
      state.maps++;
      state.opts.push(opts);
      const m = { fitBounds: (b: unknown) => state.fits.push(b), remove: () => state.removed++ };
      return m;
    },
    tileLayer: (url: string) => ({ addTo: () => state.shapes.push({ kind: "tiles", at: [0, 0], opts: { url } }) }),
    layerGroup: () => {
      const g = {
        addTo: () => g,
        clearLayers: () => {
          state.cleared++;
          state.shapes = state.shapes.filter((x) => x.kind === "tiles");
        },
      };
      return g;
    },
    circle: shape("circle"),
    latLng: (lat: number, lng: number) => ({ toBounds: (size: number) => ({ lat, lng, size }) }),
    circleMarker: shape("marker"),
  };
  return { state, L };
});
vi.mock("leaflet", () => ({ default: h.L }));

import AreaMap, { PIN_RED } from "./AreaMap";
import type { AreaAlert } from "@/lib/area";

const alert = (id: string, lat: number | null, lng: number | null, d = 500): AreaAlert => ({ id, title: `Cảnh báo ${id}`, lat, lng, distance_meters: d, level: "CRITICAL" });
const C = { lat: 10.76, lng: 106.68 };

describe("AreaMap", () => {
  beforeEach(() => {
    Object.assign(h.state, { shapes: [], fits: [], removed: 0, maps: 0, cleared: 0, opts: [] });
  });

  it("vẽ vòng tròn 3 km đúng tâm, ghim đỏ cho cảnh báo có tọa độ và căn khung theo vòng tròn", () => {
    render(<AreaMap center={C} alerts={[alert("a", 10.77, 106.69, 1200), alert("b", null, null)]} />);
    const ring = h.state.shapes.find((s) => s.kind === "circle")!;
    expect(ring.at).toEqual([10.76, 106.68]);
    expect(ring.opts.radius).toBe(3000);
    const pins = h.state.shapes.filter((s) => s.kind === "marker" && s.opts.fillColor === PIN_RED);
    expect(pins).toHaveLength(1);
    expect(pins[0].at).toEqual([10.77, 106.69]);
    expect(pins[0].tip).toBe("Cảnh báo a · 1,2 km");
    expect(h.state.shapes.some((s) => s.kind === "marker" && s.tip === "Vị trí của bạn")).toBe(true);
    expect(h.state.fits).toEqual([{ lat: 10.76, lng: 106.68, size: 6000 }]);
    expect(h.state.opts[0]).toMatchObject({ center: [10.76, 106.68], zoom: expect.any(Number) });
    expect(h.state.shapes.find((s) => s.kind === "tiles")?.opts.url).toContain("tile.openstreetmap.org");
  });

  it("dữ liệu đổi thì vẽ lại trên cùng bản đồ, không chồng ghim cũ", () => {
    const { rerender } = render(<AreaMap center={C} alerts={[alert("a", 10.77, 106.69), alert("b", 10.75, 106.67)]} />);
    rerender(<AreaMap center={{ lat: 10.8, lng: 106.7 }} alerts={[alert("c", 10.81, 106.71)]} />);
    expect(h.state.maps).toBe(1);
    const pins = h.state.shapes.filter((s) => s.kind === "marker" && s.opts.fillColor === PIN_RED);
    expect(pins.map((p) => p.tip)).toEqual(["Cảnh báo c · 500 m"]);
    expect(h.state.shapes.filter((s) => s.kind === "circle").map((s) => s.at)).toEqual([[10.8, 106.7]]);
  });

  it("gỡ bản đồ khi component bị gỡ", () => {
    const { unmount } = render(<AreaMap center={C} alerts={[]} />);
    unmount();
    expect(h.state.removed).toBe(1);
  });
});
