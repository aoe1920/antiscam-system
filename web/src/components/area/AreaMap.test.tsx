import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => {
  type Shape = { kind: string; at: [number, number]; opts: Record<string, unknown>; tip?: string; popup?: string; opened?: number };
  const state = {
    shapes: [] as Shape[],
    fits: [] as unknown[],
    flies: [] as unknown[],
    zooms: [] as number[],
    tileUrls: [] as string[],
    removed: 0,
    maps: 0,
    cleared: 0,
    opts: [] as unknown[],
  };
  const shape = (kind: string) => (at: [number, number], opts: Record<string, unknown>) => {
    const s: Shape = { kind, at, opts, opened: 0 };
    const api = {
      addTo: () => {
        state.shapes.push(s);
        return api;
      },
      bindTooltip: (t: string) => {
        s.tip = t;
        return api;
      },
      bindPopup: (html: string) => {
        s.popup = html;
        return api;
      },
      openPopup: () => {
        s.opened = (s.opened ?? 0) + 1;
        return api;
      },
      on: () => api,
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
      const m = {
        fitBounds: (b: unknown) => state.fits.push(b),
        flyToBounds: (b: unknown) => state.fits.push(b),
        flyTo: (latlng: unknown, zoom: unknown) => state.flies.push({ latlng, zoom }),
        getZoom: () => 14,
        zoomIn: (delta = 1) => state.zooms.push(delta),
        zoomOut: (delta = 1) => state.zooms.push(-delta),
        invalidateSize: () => {},
        remove: () => state.removed++,
      };
      return m;
    },
    tileLayer: (url: string) => {
      const tileShape: Shape = { kind: "tiles", at: [0, 0], opts: { url } };
      state.tileUrls.push(url);
      const api = {
        addTo: () => {
          state.shapes.push(tileShape);
          return api;
        },
        setUrl: (nextUrl: string) => {
          tileShape.opts.url = nextUrl;
          state.tileUrls.push(nextUrl);
          return api;
        },
        remove: () => {},
      };
      return api;
    },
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
import { VIETNAM_BOUNDS, type AreaAlert } from "@/lib/area";

const alert = (id: string, lat: number | null, lng: number | null, d = 500): AreaAlert => ({ id, title: `Cảnh báo ${id}`, lat, lng, distance_meters: d, level: "CRITICAL" });
const C = { lat: 10.76, lng: 106.68 };

describe("AreaMap", () => {
  beforeEach(() => {
    Object.assign(h.state, { shapes: [], fits: [], flies: [], zooms: [], tileUrls: [], removed: 0, maps: 0, cleared: 0, opts: [] });
  });

  it("chưa có vị trí thì xem cả nước, chỉ vẽ ghim cảnh báo", () => {
    render(<AreaMap center={null} alerts={[alert("a", 21.03, 105.85, Number.NaN)]} />);
    expect(h.state.shapes.filter((s) => s.kind !== "tiles")).toHaveLength(1);
    expect(h.state.shapes.find((s) => s.kind === "marker")?.tip).toBe("Cảnh báo a");
    expect(h.state.fits).toEqual([VIETNAM_BOUNDS]);
  });

  it("vẽ vòng tròn 3 km đúng tâm, ghim đỏ có popup Google Maps và bật thu phóng con lăn trực tiếp", () => {
    render(<AreaMap center={C} alerts={[alert("a", 10.77, 106.69, 1200), alert("b", null, null)]} />);
    const ring = h.state.shapes.find((s) => s.kind === "circle")!;
    expect(ring.at).toEqual([10.76, 106.68]);
    expect(ring.opts.radius).toBe(3000);
    const pins = h.state.shapes.filter((s) => s.kind === "marker" && s.opts.fillColor === PIN_RED);
    expect(pins).toHaveLength(1);
    expect(pins[0].at).toEqual([10.77, 106.69]);
    expect(pins[0].tip).toBe("Cảnh báo a · 1,2 km");
    expect(pins[0].popup).toContain("google.com/maps/search/?api=1&query=10.77,106.69");
    expect(h.state.shapes.some((s) => s.kind === "marker" && s.tip === "Vị trí của bạn")).toBe(true);
    expect(h.state.fits).toEqual([{ lat: 10.76, lng: 106.68, size: 6000 }]);
    expect(h.state.opts[0]).toMatchObject({ center: [10.76, 106.68], scrollWheelZoom: true, zoomControl: false });
    expect(h.state.shapes.find((s) => s.kind === "tiles")?.opts.url).toContain("tile.openstreetmap.org");
  });

  it("dữ liệu cảnh báo đổi trên cùng tâm không giật lại khung nhìn; đổi tâm thì căn lại", () => {
    const { rerender } = render(<AreaMap center={C} alerts={[alert("a", 10.77, 106.69)]} />);
    expect(h.state.fits).toHaveLength(1);
    rerender(<AreaMap center={C} alerts={[alert("a", 10.77, 106.69), alert("b", 10.75, 106.67)]} />);
    expect(h.state.fits).toHaveLength(1);
    rerender(<AreaMap center={{ lat: 10.8, lng: 106.7 }} alerts={[alert("c", 10.81, 106.71)]} />);
    expect(h.state.maps).toBe(1);
    expect(h.state.fits).toHaveLength(2);
    const pins = h.state.shapes.filter((s) => s.kind === "marker" && s.opts.fillColor === PIN_RED);
    expect(pins.map((p) => p.tip)).toEqual(["Cảnh báo c · 500 m"]);
    expect(h.state.shapes.filter((s) => s.kind === "circle").map((s) => s.at)).toEqual([[10.8, 106.7]]);
  });

  it("hỗ trợ cụm điều khiển kiểu Google Maps: chuyển Vệ tinh/Bản đồ, thu phóng +/-, định vị tâm và bay tới ghim", async () => {
    const u = userEvent.setup();
    const onLocate = vi.fn();
    const { rerender } = render(
      <AreaMap center={C} alerts={[alert("a", 10.77, 106.69, 1200)]} onLocate={onLocate} />,
    );
    await u.click(screen.getByRole("button", { name: "Vệ tinh" }));
    expect(h.state.shapes.find((s) => s.kind === "tiles")?.opts.url).toContain("World_Imagery");
    await u.click(screen.getByRole("button", { name: "Bản đồ" }));
    expect(h.state.shapes.find((s) => s.kind === "tiles")?.opts.url).toContain("tile.openstreetmap.org");

    await u.click(screen.getByRole("button", { name: "Phóng to bản đồ" }));
    await u.click(screen.getByRole("button", { name: "Thu nhỏ bản đồ" }));
    expect(h.state.zooms).toEqual([1, -1]);

    await u.click(screen.getByRole("button", { name: "Về tâm vị trí trên bản đồ" }));
    expect(onLocate).toHaveBeenCalledTimes(1);
    expect(h.state.fits).toHaveLength(2);

    rerender(
      <AreaMap
        center={C}
        alerts={[alert("a", 10.77, 106.69, 1200)]}
        focusAlert={{ id: "a", seq: 1 }}
        onLocate={onLocate}
      />,
    );
    expect(h.state.flies).toEqual([{ latlng: [10.77, 106.69], zoom: 16 }]);
    const pin = h.state.shapes.find((s) => s.kind === "marker" && s.opts.fillColor === PIN_RED)!;
    expect(pin.opened).toBe(1);
  });

  it("gỡ bản đồ khi component bị gỡ", () => {
    const { unmount } = render(<AreaMap center={C} alerts={[]} />);
    unmount();
    expect(h.state.removed).toBe(1);
  });
});
